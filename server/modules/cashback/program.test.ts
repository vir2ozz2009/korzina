import { env } from "cloudflare:workers";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { CashbackProgram } from "../../../src/shared/contracts/cashback";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
afterAll(() => vi.useRealTimers());
const shop = "korzina-demo-test2";
const path = "/api/seller/cashback?store=test2";
const terms = { rateBps: 500, limitBps: 2000 };
async function setup() {
  await shopCatalogSql(
    "DELETE FROM settings WHERE key='cashback_program' OR key LIKE 'cashback_program_audit:%'",
    [],
    shop,
  );
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'cashback',1)")
    .bind(shop)
    .run();
  vi.setSystemTime(Date.now() + 30_001);
  return sellerFixture(shop);
}
it("keeps draft conditions separate, publishes, pauses and resumes with version conflicts", async () => {
  const owner = await setup();
  expect(await (await getAuth(path, owner.headers)).json()).toEqual({
    revision: 0,
    status: "draft",
    draft: null,
    published: null,
  });
  const saved = await postAuth(path, { action: "save", expectedRevision: 0, terms }, owner.headers);
  expect(await saved.json()).toMatchObject({ revision: 1, status: "draft", draft: terms, published: null });
  const published = await postAuth(path, { action: "publish", expectedRevision: 1, terms }, owner.headers);
  expect(await published.json()).toMatchObject({ revision: 2, status: "active", draft: null, published: terms });
  const changed = { rateBps: 600, limitBps: 2500 };
  expect(
    await (await postAuth(path, { action: "save", expectedRevision: 2, terms: changed }, owner.headers)).json(),
  ).toMatchObject({ revision: 3, status: "active", draft: changed, published: terms, publishedRevision: 2 });
  expect((await postAuth(path, { action: "pause", expectedRevision: 2 }, owner.headers)).status).toBe(409);
  expect(await (await postAuth(path, { action: "pause", expectedRevision: 3 }, owner.headers)).json()).toMatchObject({
    revision: 4,
    status: "paused",
    published: terms,
    draft: changed,
  });
  expect(await (await postAuth(path, { action: "resume", expectedRevision: 4 }, owner.headers)).json()).toMatchObject({
    revision: 5,
    status: "active",
    published: terms,
    draft: changed,
  });
});
it("replays once but verifies current manager rights and feature availability before replay", async () => {
  await setup();
  const manager = await sellerFixture(shop, "employee", []);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE shop_id=? AND account_id=?")
    .bind(shop, manager.accountId)
    .run();
  const headers = { ...manager.headers, "Idempotency-Key": crypto.randomUUID() };
  const input = { action: "publish", expectedRevision: 0, terms };
  const response = await postAuth(path, input, headers);
  expect(response.status).toBe(200);
  const result = await response.json<CashbackProgram>();
  expect(await (await postAuth(path, input, headers)).json()).toEqual(result);
  await env.PLATFORM.prepare(
    "UPDATE memberships SET team_role='cashier',permissions='[\"payments\"]' WHERE shop_id=? AND account_id=?",
  )
    .bind(shop, manager.accountId)
    .run();
  expect((await postAuth(path, input, headers)).status).toBe(403);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE shop_id=? AND account_id=?")
    .bind(shop, manager.accountId)
    .run();
  await env.PLATFORM.prepare("UPDATE feature_overrides SET enabled=0 WHERE shop_id=? AND key='cashback'")
    .bind(shop)
    .run();
  vi.setSystemTime(Date.now() + 30_001);
  expect((await postAuth(path, input, headers)).status).toBe(403);
});
it("rejects guests, payments-only staff, out-of-range and fractional percentages", async () => {
  const owner = await setup();
  const cashier = await sellerFixture(shop, "employee", ["payments"]);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='cashier' WHERE shop_id=? AND account_id=?")
    .bind(shop, cashier.accountId)
    .run();
  expect((await getAuth(path)).status).toBe(401);
  expect((await getAuth(path, cashier.headers)).status).toBe(403);
  for (const rateBps of [0, 10001, 0.5])
    expect(
      (await postAuth(path, { action: "save", expectedRevision: 0, terms: { ...terms, rateBps } }, owner.headers))
        .status,
    ).toBe(400);
  expect((await postAuth(path, { action: "pause", expectedRevision: 0 }, owner.headers)).status).toBe(400);
});
it("calculates an isolated example from current prices without touching carts, stock, orders or balances", async () => {
  const owner = await setup();
  await shopCatalogSql(
    "UPDATE variants SET price_minor=100000,old_price_minor=120000,stock=10,visible=1 WHERE id='sku-01'",
    [],
    shop,
  );
  const state = () =>
    shopCatalogSql(
      "SELECT (SELECT COUNT(*) FROM carts) AS carts,(SELECT COUNT(*) FROM orders) AS orders,(SELECT COUNT(*) FROM cashback_accounts) AS accounts,(SELECT COUNT(*) FROM cashback_events) AS events,(SELECT stock FROM variants WHERE id='sku-01') AS stock",
      [],
      shop,
    );
  const before = await state();
  const response = await postAuth(
    "/api/seller/cashback/example?store=test2",
    {
      terms,
      availableMinor: 35000,
      selection: { mode: "spend", amountMinor: null, withoutDiscounts: true },
      lines: [{ variantId: "sku-01", quantity: 1 }],
    },
    owner.headers,
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    cart: { totalMinor: 100000, lines: [{ variantId: "sku-01", priceMinor: 100000 }] },
    quote: { maximumMinor: 20000, spendMinor: 20000, earnMinor: 0 },
    totalMinor: 80000,
  });
  expect(await state()).toEqual(before);
  const foreign = await sellerFixture("korzina-demo-lavka");
  expect((await getAuth(path, foreign.headers)).status).toBe(403);
});
