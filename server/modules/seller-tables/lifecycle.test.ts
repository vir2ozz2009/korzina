import { runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import * as xlsx from "@e965/xlsx";
import { strToU8, zipSync } from "fflate";
import { beforeAll, expect, it } from "vitest";
import type { TablePreview } from "../../../src/shared/contracts/seller-tables";
import { cleanupRecords, day } from "../../shop/cleanup";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, catalogStub } from "../catalog/testing";
import { readWorkbook } from "./workbook";

beforeAll(setupPlatform);
const path = (s: string) => `/api/seller/tables/${s}?store=lavka`;
async function file(headers: Record<string, string>) {
  const response = await getAuth(path("products"), headers);
  return xlsx.read(await response.arrayBuffer(), { type: "array" });
}
async function upload(book: xlsx.WorkBook, headers: Record<string, string>) {
  return exports.default.fetch(
    new Request(`https://demo.korzina.app${path("preview")}`, {
      method: "POST",
      headers,
      body: xlsx.write(book, { type: "array", bookType: "xlsx" }),
    }),
  );
}
function data(book: xlsx.WorkBook, count: number) {
  const header = xlsx.utils.sheet_to_json<string[]>(book.Sheets.Товары, { header: 1 })[0];
  book.Sheets.Товары = xlsx.utils.json_to_sheet(
    Array.from({ length: count }, (_, i) => ({ Название: `ST lifecycle ${i}`, Цена: 5, Фасовка: "1 шт" })),
    { header },
  );
}
it("ST-14: 1000 rows allowed, 1001/byte/cell/formula/external link limits reject before writes", async () => {
  const { headers } = await sellerFixture("korzina-demo-lavka"),
    book = await file(headers);
  data(book, 1000);
  const accepted = await upload(book, headers);
  expect(accepted.status, await accepted.clone().text()).toBe(200);
  expect((await accepted.json<TablePreview>()).added).toBe(1000);
  data(book, 1001);
  const rejected = await upload(book, headers);
  expect(rejected.status).toBe(400);
  const oversized = await exports.default.fetch(
    new Request(`https://demo.korzina.app${path("preview")}`, {
      method: "POST",
      headers,
      body: new Uint8Array(10 * 1024 * 1024 + 1),
    }),
  );
  expect(oversized.status).toBe(413);
  for (const [name, text, message] of [
    ["xl/worksheets/sheet1.xml", "<c>1</c>".repeat(100001), "100 000"],
    ["xl/externalLinks/externalLink1.xml", "<x/>", "Внешние связи"],
    ["xl/worksheets/sheet1.xml", " ".repeat(50 * 1024 * 1024 + 1), "50 МБ"],
  ])
    await expect(readWorkbook(zipSync({ [name]: strToU8(text) }))).rejects.toThrow(message);
});
it("ST-07/14: replay protection survives command cleanup, expires safely, cleanup is bounded", async () => {
  const { headers } = await sellerFixture("korzina-demo-lavka"),
    book = await file(headers);
  data(book, 1);
  const plan = await (await upload(book, headers)).json<TablePreview>();
  const key = crypto.randomUUID(),
    command = { id: plan.id, version: plan.version, choice: "file" };
  const apply = () => postAuth(path("apply"), command, { ...headers, "Idempotency-Key": key });
  expect((await apply()).status).toBe(200);
  await catalogSql("DELETE FROM idempotency WHERE key=?", key);
  expect((await apply()).status).toBe(200);
  const repeat = await (await upload(book, headers)).json<TablePreview>();
  expect(repeat.added).toBe(0);
  await catalogSql("UPDATE table_previews SET expires_at=? WHERE id=?", Date.now() - 1, plan.id);
  expect((await apply()).status).toBe(409);
  const now = Date.now() + 400 * day;
  await runInDurableObject(catalogStub(), (_instance, ctx) => {
    const before = ctx.storage.sql.exec<{ n: number }>("SELECT count(*) AS n FROM table_base_rows").one().n;
    cleanupRecords(ctx.storage, now, 1);
    const after = ctx.storage.sql.exec<{ n: number }>("SELECT count(*) AS n FROM table_base_rows").one().n;
    expect(before - after).toBeLessThanOrEqual(100);
    for (let i = 0; i < 80; i++) cleanupRecords(ctx.storage, now, 4);
    for (const table of [
      "table_bases",
      "table_base_rows",
      "table_previews",
      "table_preview_rows",
      "table_import_history",
      "table_import_changes",
    ])
      expect(ctx.storage.sql.exec<{ n: number }>(`SELECT count(*) AS n FROM ${table}`).one().n).toBe(0);
  });
});
it("ST-13/15: photo-only edits, omitted rows and no-op preserve catalog versions", async () => {
  const { headers } = await sellerFixture("korzina-demo-lavka"),
    book = await file(headers);
  const before = (await catalogSql("SELECT version,seller_stock_version FROM catalog_state WHERE id=1"))[0];
  const values = xlsx.utils.sheet_to_json<Record<string, string | number>>(book.Sheets.Товары);
  values[0]["Фото 1"] = "https://unreachable.invalid/photo";
  book.Sheets.Товары = xlsx.utils.json_to_sheet(values);
  const plan = await (await upload(book, headers)).json<TablePreview>();
  expect(plan.errors).toEqual([]);
  expect(plan.changed).toBe(0);
  const response = await postAuth(path("apply"), { id: plan.id, version: plan.version, choice: "current" }, headers);
  expect(response.status).toBe(200);
  expect((await catalogSql("SELECT version,seller_stock_version FROM catalog_state WHERE id=1"))[0]).toEqual(before);
});

it("ST-02: round trip preserves description whitespace and newlines", async () => {
  const { headers } = await sellerFixture("korzina-demo-lavka");
  await catalogSql("UPDATE products SET description=? WHERE id='product-01'", "  Учебное описание\nВторая строка  ");
  const book = await file(headers);
  const plan = await (await upload(book, headers)).json<TablePreview>();
  expect(plan.errors).toEqual([]);
  expect(plan.changed).toBe(0);
});
