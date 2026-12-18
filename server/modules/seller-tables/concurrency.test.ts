import { exports } from "cloudflare:workers";
import * as xlsx from "@e965/xlsx";
import { beforeAll, expect, it } from "vitest";
import type { OrderResult } from "../../../src/shared/contracts/checkout";
import type { TablePreview } from "../../../src/shared/contracts/seller-tables";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { buy, customer, getQuote, setupCheckout } from "../checkout/testing";

beforeAll(async () => {
  await setupPlatform();
  await setupCheckout();
});
const path = (s: string) => `/api/seller/tables/${s}?store=lavka`;
async function download(headers: Record<string, string>) {
  return xlsx.read(await (await getAuth(path("products"), headers)).arrayBuffer(), { type: "array" });
}
async function upload(book: xlsx.WorkBook, headers: Record<string, string>) {
  const response = await exports.default.fetch(
    new Request(`https://demo.korzina.app${path("preview")}`, {
      method: "POST",
      headers,
      body: xlsx.write(book, { type: "array", bookType: "xlsx" }),
    }),
  );
  expect(response.status, await response.clone().text()).toBe(200);
  return response.json<TablePreview>();
}
const apply = (p: TablePreview, headers: Record<string, string>) =>
  postAuth(path("apply"), { id: p.id, version: p.version, choice: "file" }, headers);
function replace(book: xlsx.WorkBook, rows: Record<string, string | number>[]) {
  const header = xlsx.utils.sheet_to_json<string[]>(book.Sheets.Товары, { header: 1 })[0];
  book.Sheets.Товары = xlsx.utils.json_to_sheet(rows, { header });
}
it("ST-07: competing authors/plans consume one base atomically", async () => {
  const first = await sellerFixture("korzina-demo-lavka"),
    second = await sellerFixture("korzina-demo-lavka");
  const a = await download(first.headers),
    b = structuredClone(a);
  replace(a, [{ Название: "Concurrent A", Цена: 1 }]);
  replace(b, [{ Название: "Concurrent B", Цена: 1 }]);
  const [pa, pb] = await Promise.all([upload(a, first.headers), upload(b, second.headers)]);
  const results = await Promise.all([apply(pa, first.headers), apply(pb, second.headers)]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(
    (await catalogSql("SELECT count(*) AS n FROM products WHERE name IN ('Concurrent A','Concurrent B')"))[0].n,
  ).toBe(1);
});
it("ST-06/15: checkout/import and cancellation/import preserve the purchased reserve", async () => {
  const { headers } = await sellerFixture("korzina-demo-lavka");
  await catalogSql("UPDATE variants SET stock=10,price_minor=50000,old_price_minor=NULL WHERE id='sku-05'");
  await catalogSql("UPDATE products SET visible=1,published=1,sale_pause=NULL WHERE id='product-05'");
  const book = await download(headers),
    saved = xlsx.utils
      .sheet_to_json<Record<string, string | number>>(book.Sheets.Товары)
      .find((r) => r["Фасовка Korzina"] === "sku-05");
  if (!saved) throw new Error("fixture");
  replace(book, [{ ...saved, Остаток: 20 }]);
  const plan = await upload(book, headers),
    cookie = await customer("sku-05"),
    quote = await getQuote(cookie);
  const [imported, bought] = await Promise.all([
    apply(plan, headers),
    buy("checkout", { quoteRevision: quote.quoteRevision, payment: "cash" }, cookie),
  ]);
  expect([200, 409]).toContain(imported.status);
  expect(bought.status, await bought.clone().text()).toBe(201);
  const order = await bought.json<OrderResult>();
  const quantity = Number((await catalogSql("SELECT stock FROM variants WHERE id='sku-05'"))[0].stock);
  expect(quantity).toBe(imported.status === 200 ? 19 : 9);
  const next = await download(headers),
    v = xlsx.utils
      .sheet_to_json<Record<string, string | number>>(next.Sheets.Товары)
      .find((r) => r["Фасовка Korzina"] === "sku-05");
  if (!v) throw new Error("fixture");
  replace(next, [{ ...v, Остаток: 30 }]);
  const cancelPlan = await upload(next, headers);
  const cancelKey = crypto.randomUUID();
  const cancel = () =>
    postAuth(
      `/api/orders/${order.number}/cancel?shop=lavka`,
      { expectedVersion: 0 },
      { Cookie: cookie, "Idempotency-Key": cancelKey },
    );
  const [stock, cancelled] = await Promise.all([apply(cancelPlan, headers), cancel()]);
  expect([200, 409]).toContain(stock.status);
  expect(cancelled.status, await cancelled.clone().text()).toBe(200);
  const finalStock = (await catalogSql("SELECT stock FROM variants WHERE id='sku-05'"))[0].stock;
  expect(finalStock).toBe(stock.status === 200 ? 31 : quantity + 1);
  expect((await cancel()).status).toBe(200);
  expect((await catalogSql("SELECT stock FROM variants WHERE id='sku-05'"))[0].stock).toBe(finalStock);
});
it("ST-01: empty working sheet never imports the instruction example", async () => {
  const { headers } = await sellerFixture("korzina-demo-lavka");
  const book = await download(headers);
  replace(book, []);
  const plan = await upload(book, headers);
  expect(plan.empty).toBe(true);
  expect(plan.added).toBe(0);
  expect(plan.changes).toEqual([]);
});
