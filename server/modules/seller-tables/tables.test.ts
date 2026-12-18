import { env, exports } from "cloudflare:workers";
import * as xlsx from "@e965/xlsx";
import { beforeAll, expect, it } from "vitest";
import type { TablePreview } from "../../../src/shared/contracts/seller-tables";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";

const shop = "korzina-demo-lavka";
const path = (s: string) => `/api/seller/tables/${s}${s.includes("?") ? "&" : "?"}store=lavka`;
type Book = xlsx.WorkBook;
beforeAll(setupPlatform);
async function download(headers: Record<string, string>) {
  const response = await getAuth(path("products"), headers);
  expect(response.status, await response.clone().text()).toBe(200);
  return xlsx.read(await response.arrayBuffer(), { type: "array" });
}
function rows(book: Book) {
  return xlsx.utils.sheet_to_json<Record<string, string | number>>(book.Sheets.Товары, { defval: "" });
}
function setRows(book: Book, data: ReturnType<typeof rows>) {
  const headers = xlsx.utils.sheet_to_json<string[]>(book.Sheets.Товары, { header: 1 })[0];
  book.Sheets.Товары = xlsx.utils.json_to_sheet(data, { header: headers });
}
async function preview(book: Book, headers: Record<string, string>, expected = 200) {
  const response = await exports.default.fetch(
    new Request(`https://demo.korzina.app${path("preview")}`, {
      method: "POST",
      headers,
      body: xlsx.write(book, { type: "array", bookType: "xlsx" }),
    }),
  );
  expect(response.status, await response.clone().text()).toBe(expected);
  return response.json<TablePreview>();
}
async function apply(
  plan: TablePreview,
  headers: Record<string, string>,
  choice = "current",
  key = crypto.randomUUID(),
) {
  return postAuth(
    path("apply"),
    { id: plan.id, version: plan.version, choice },
    { ...headers, "Idempotency-Key": key },
  );
}
it("ST-01/02/07/13: empty template, 50 products, repeat/reorder/photo-only and one base", async () => {
  const owner = await sellerFixture(shop),
    book = await download(owner.headers);
  const first = await preview(book, owner.headers);
  expect(first.errors).toEqual([]);
  expect(first.added).toBe(0);
  expect(first.changed).toBe(0);
  const data = Array.from({ length: 50 }, (_, i) => ({
    Название: `ST-01 ${i}`,
    Категория: `ST category ${i % 3}`,
    Фасовка: "1 кг",
    Цена: 100,
    Остаток: 10,
    "Фото 1": "https://invalid.example/do-not-fetch",
  }));
  setRows(book, data);
  const plan = await preview(book, owner.headers);
  expect(plan.errors).toEqual([]);
  expect(plan.added).toBe(50);
  expect(plan.groups).toHaveLength(3);
  const key = crypto.randomUUID(),
    saved = await apply(plan, owner.headers, "current", key);
  expect(saved.status, await saved.clone().text()).toBe(200);
  const outcome = (await saved.json<TablePreview>()).result;
  expect(outcome?.added).toBe(50);
  expect(outcome?.created).toHaveLength(50);
  expect((await apply(plan, owner.headers, "current", key)).status).toBe(200);
  expect((await apply(plan, owner.headers, "current")).status).toBe(200);
  setRows(
    book,
    data.toReversed().map((r) => ({ ...r, "Фото 1": "https://other.invalid" })),
  );
  const repeated = await preview(book, owner.headers);
  expect(repeated.added).toBe(0);
  expect(repeated.changed).toBe(0);
  setRows(book, [...data, { ...data[0], Название: "ST 51" }]);
  await preview(book, owner.headers, 409);
  const count = await catalogSql("SELECT count(*) AS n FROM products WHERE name LIKE 'ST-01 %'");
  expect(count[0].n).toBe(50);
  expect((await catalogSql("SELECT count(*) AS n FROM table_import_history"))[0].n).toBe(1);
  expect(
    (
      await catalogSql(
        "SELECT count(*) AS n FROM product_photos WHERE product_id IN (SELECT id FROM products WHERE name LIKE 'ST-01 %')",
      )
    )[0].n,
  ).toBe(0);
});
it("ST-03/04/14: row errors are atomic, normalized duplicate names and formulas", async () => {
  const owner = await sellerFixture(shop),
    book = await download(owner.headers);
  setRows(book, [
    { Название: "Invalid ST", Фасовка: " 1 кг", Цена: -1 },
    { Название: "Invalid ST", Фасовка: "1 КГ ", Цена: "1.00001" },
  ]);
  const plan = await preview(book, owner.headers);
  expect(plan.errors.map((e) => e.row)).toEqual(expect.arrayContaining([2, 3]));
  expect(plan.errors.some((e) => e.message === "Название повторяется")).toBe(true);
  expect((await apply(plan, owner.headers)).status).toBe(400);
  expect(await catalogSql("SELECT id FROM products WHERE name='Invalid ST'")).toEqual([]);
  book.Sheets.Товары.G2 = { t: "n", v: 4, f: "2+2" };
  const formula = await preview(book, owner.headers);
  expect(formula.errors.some((e) => e.message === "Формулы не поддерживаются")).toBe(true);
});
it("ST-05/06: three-way merge, stock ABA, stale plan and unrelated fields", async () => {
  const owner = await sellerFixture(shop);
  await catalogSql(
    "UPDATE variants SET stock=10,price_minor=100,old_price_minor=NULL,promo_starts_at=NULL,promo_ends_at=NULL WHERE id='sku-01'",
  );
  const book = await download(owner.headers),
    all = rows(book),
    target = all.find((r) => r["Фасовка Korzina"] === "sku-01");
  expect(target).toBeDefined();
  if (!target) throw new Error("fixture");
  await catalogSql("UPDATE variants SET stock=8,price_minor=110 WHERE id='sku-01'");
  const unchanged = await preview(book, owner.headers);
  expect(unchanged.changed).toBe(0);
  setRows(book, [{ ...target, Цена: 120, Остаток: 20, Описание: "ST independent edit" }]);
  const plan = await preview(book, owner.headers);
  expect(plan.errors).toEqual([]);
  expect(plan.changes.filter((c) => c.conflict)).toHaveLength(2);
  await catalogSql("UPDATE variants SET stock=7 WHERE id='sku-01'");
  const stale = await apply(plan, owner.headers, "file");
  expect(stale.status, await stale.clone().text()).toBe(409);
  const fresh = (await stale.json<{ error: { details: { preview: TablePreview } } }>()).error.details.preview;
  expect(fresh.version).not.toBe(plan.version);
  const success = await apply(fresh, owner.headers, "file");
  expect(success.status, await success.clone().text()).toBe(200);
  expect((await catalogSql("SELECT stock,price_minor FROM variants WHERE id='sku-01'"))[0]).toEqual({
    stock: 20,
    price_minor: 120,
  });
  const next = await download(owner.headers),
    sku = rows(next).find((r) => r["Фасовка Korzina"] === "sku-01");
  if (!sku) throw new Error("fixture");
  setRows(next, [{ ...sku, Остаток: 30 }]);
  await catalogSql("UPDATE variants SET stock=19 WHERE id='sku-01'");
  await catalogSql("UPDATE variants SET stock=20 WHERE id='sku-01'");
  const aba = await preview(next, owner.headers);
  expect(aba.changes.find((c) => c.field === "stock")?.conflict).toBe(true);
  expect((await apply(aba, owner.headers, "current")).status).toBe(200);
  expect((await catalogSql("SELECT stock FROM variants WHERE id='sku-01'"))[0].stock).toBe(20);
});
it("ST-08/09: strict products+stock, author isolation, store and revocation", async () => {
  const owner = await sellerFixture(shop),
    other = await sellerFixture(shop),
    book = await download(owner.headers);
  const plan = await preview(book, owner.headers);
  expect((await getAuth(path(`previews/${plan.id}`), other.headers)).status).toBe(404);
  for (const permissions of [["products"], ["stock"], ["exports"]]) {
    const staff = await sellerFixture(shop, "employee", permissions);
    await env.PLATFORM.prepare("UPDATE memberships SET team_role='custom' WHERE account_id=?")
      .bind(staff.accountId)
      .run();
    const response = await exports.default.fetch(
      new Request(`https://demo.korzina.app${path("preview")}`, {
        method: "POST",
        headers: staff.headers,
        body: xlsx.write(book, { type: "array", bookType: "xlsx" }),
      }),
    );
    expect(response.status).toBe(403);
    expect((await getAuth(path("products"), staff.headers)).status).toBe(permissions.includes("products") ? 200 : 403);
    expect((await getAuth(path("orders?from=2026-12-01&to=2026-12-18"), staff.headers)).status).toBe(
      permissions.includes("exports") ? 200 : 403,
    );
  }
  const mismatched = xlsx.utils.sheet_to_json<string[]>(book.Sheets.Korzina, { header: 1 });
  mismatched[0][2] = "another-shop";
  book.Sheets.Korzina = xlsx.utils.aoa_to_sheet(mismatched);
  await preview(book, owner.headers, 400);
  await env.PLATFORM.prepare("UPDATE memberships SET revoked_at=? WHERE account_id=?")
    .bind(Date.now(), owner.accountId)
    .run();
  expect((await getAuth(path(`previews/${plan.id}`), owner.headers)).status).toBe(403);
});
