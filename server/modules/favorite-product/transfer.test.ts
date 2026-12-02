import { runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { mergeBuyer } from "../buyer/merge";
import { catalogSql, catalogStub } from "../catalog/testing";
import { buyer, confirm, get, post, sellerPath, shop, terms } from "./testing";

beforeAll(setupPlatform);
afterEach(() => vi.useRealTimers());

it("ЛТ-15/18: identity transfer keeps target choice, later restriction and one order basis; backup preserves all", async () => {
  vi.useFakeTimers({ now: new Date("2026-12-02T12:00:00Z"), toFake: ["Date"] });
  const owner = await sellerFixture(shop);
  const a = await buyer(141);
  const b = await buyer(142);
  const threshold = { amountMinor: 49000, windowDays: 2 };
  const publish = (expectedRevision: number, changeDays: number) =>
    postAuth(
      sellerPath,
      { action: "publish", expectedRevision, terms: { ...terms, threshold, changeDays } },
      owner.headers,
    );
  await catalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(1,'telegram:141',?,'ready','confirmed',?),(2,'telegram:142',?,'ready','confirmed',?)",
    Date.now(),
    JSON.stringify(snapshot),
    Date.now(),
    JSON.stringify(snapshot),
  );
  for (const number of [1, 2]) {
    const response = await postAuth(
      `/api/seller/orders/${number}/transition?store=lavka`,
      {
        action: "markPickedUp",
        expectedRevision: 0,
      },
      owner.headers,
    );
    expect(response.status).toBe(200);
  }
  expect((await publish(0, 3)).status).toBe(200);
  expect((await post("", await confirm("sku-01", a), a)).status).toBe(200);
  expect((await publish(1, 1)).status).toBe(200);
  const target = await (await post("", await confirm("sku-05", b), b)).json<{ current: object }>();
  expect(target.current).toMatchObject({ productId: "product-05" });
  await runInDurableObject(catalogStub(), (_instance, { storage }) =>
    storage.transactionSync(() => {
      const transfer = () => mergeBuyer(storage, "telegram:141", "telegram:142", { id: shop, mediaOrigin: "" });
      transfer();
      transfer();
    }),
  );
  expect(await (await get("", b)).json()).toMatchObject({
    choiceRevision: 2,
    current: target.current,
    future: null,
    changeAllowedAt: Date.parse("2026-12-04T17:00:00Z"),
    participation: { countedMinor: 98000 },
  });
  expect(await catalogSql("SELECT number,customer FROM favorite_product_purchases ORDER BY number")).toEqual([
    { number: 1, customer: "telegram:142" },
    { number: 2, customer: "telegram:142" },
  ]);
  const plan = await catalogSql(
    "EXPLAIN QUERY PLAN SELECT TOTAL(amount_minor) FROM favorite_product_purchases WHERE customer=? AND qualified_at>=? AND qualified_at<=?",
    "telegram:142",
    Date.now() - 86400000,
    Date.now(),
  );
  expect(plan.map((row) => row.detail).join(" ")).toMatch(/SEARCH.*COVERING INDEX favorite_product_purchase_window/);
  const original = await catalogStub().backupSnapshot();
  const copy = await exports.RestoreShop.get(exports.RestoreShop.idFromName(shop)).restoreSnapshot(original);
  const favoriteState = (value: typeof original) =>
    value.tables.filter(
      (table) => table.name.startsWith("favorite_product") || ["settings", "orders"].includes(table.name),
    );
  expect(favoriteState(copy)).toEqual(favoriteState(original));
  expect(
    favoriteState(await catalogStub("korzina-demo-test2").backupSnapshot())
      .filter((table) => table.name.startsWith("favorite_product"))
      .every(({ rows }) => rows.length === 0),
  ).toBe(true);
  const publicCatalog = "/api/catalog/document?shop=lavka&limit=2";
  const anonymous = await getAuth(publicCatalog);
  const authenticated = await getAuth(publicCatalog, b);
  expect(anonymous.status).toBe(200);
  expect(authenticated.status).toBe(200);
  expect(await authenticated.json()).toEqual(await anonymous.json());
});
