import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("snapshots group recipients, reports partial errors and replays without duplicate offers", async () => {
  const shop = "korzina-demo-test2";
  const seller = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  const snap = JSON.stringify({ ...snapshot, customerName: "Группа", customerNameKey: "группа" });
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(8901,'telegram:8901',1,'placed','unpaid',?),(8902,'guest:8902',2,'placed','unpaid',?)",
    [snap, snap],
    shop,
  );
  const list = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("группа")}`, seller.headers)
  ).json<{ items: { id: string }[] }>();
  const payload = {
    selection: { type: "ids", ids: list.items.map((x) => x.id) },
    offer: {
      goal: "next",
      kind: "automatic",
      discount: { type: "percent", value: 1000 },
      scope: { type: "all" },
      minimumMinor: 0,
      throughDate: null,
    },
  };
  const key = crypto.randomUUID();
  const send = () =>
    postAuth("/api/seller/personal-offers/batches?store=test2", payload, { ...seller.headers, "Idempotency-Key": key });
  const result = await send();
  expect(result.status).toBe(200);
  const body = await result.json<{ id: string; issued: number; failed: number }>();
  expect(body).toMatchObject({ issued: 1, failed: 1 });
  expect((await send()).status).toBe(200);
  expect(await shopCatalogSql("SELECT COUNT(*) AS n FROM personal_offer_links", [], shop)).toEqual([{ n: 1 }]);
});

it("freezes all matching confirmed customers at confirmation and ignores later matches", async () => {
  const shop = "korzina-demo-test2";
  const seller = await sellerFixture(shop);
  const now = Date.now();
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  const snap = JSON.stringify({ ...snapshot, customerName: "Возврат", customerNameKey: "возврат" });
  for (const [id, subject, days] of [
    [8951, "telegram:old", 100],
    [8952, "telegram:new", 2],
    [8953, "guest:old", 100],
  ] as const) {
    await shopCatalogSql(
      "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,'completed','paid',?)",
      [id, subject, now - days * 86400000, snap],
      shop,
    );
    await shopCatalogSql(
      "INSERT INTO buyer_order_events(order_number,actor,event,created_at) VALUES(?,'seller','order.complete',?)",
      [id, now - days * 86400000],
      shop,
    );
  }
  const input = {
    selection: { type: "all", inactiveDays: 30 },
    offer: {
      goal: "next",
      kind: "automatic",
      discount: { type: "percent", value: 500 },
      scope: { type: "all" },
      minimumMinor: 0,
      throughDate: null,
    },
  };
  const key = crypto.randomUUID();
  const send = () =>
    postAuth("/api/seller/personal-offers/batches?store=test2", input, { ...seller.headers, "Idempotency-Key": key });
  const result = await send();
  expect(result.status).toBe(200);
  const body = await result.json<{ id: string; issued: number; failed: number; pending: number }>();
  expect(body).toMatchObject({ issued: 1, failed: 0, pending: 0 });
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(8954,'telegram:later',?,'completed','paid',?)",
    [now - 100 * 86400000, snap],
    shop,
  );
  await shopCatalogSql(
    "INSERT INTO buyer_order_events(order_number,actor,event,created_at) VALUES(8954,'seller','order.complete',?)",
    [now - 100 * 86400000],
    shop,
  );
  expect(await (await send()).json()).toMatchObject({ id: body.id, issued: 1, failed: 0, pending: 0 });
  expect(
    await shopCatalogSql(
      "SELECT l.customer FROM personal_offer_links l JOIN personal_issue_batch_items b ON b.offer_id=l.offer_id WHERE b.batch_id=?",
      [body.id],
      shop,
    ),
  ).toEqual([{ customer: "telegram:old" }]);
});

it("retries only failed recipients, leaving successful offer identifiers unchanged", async () => {
  const shop = "korzina-demo-test2";
  const seller = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  const snap = JSON.stringify({ ...snapshot, customerName: "Повтор", customerNameKey: "повтор" });
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(8961,'telegram:8961',1,'placed','unpaid',?)",
    [snap],
    shop,
  );
  const refs = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("повтор")}`, seller.headers)
  ).json<{ items: { id: string }[] }>();
  await shopCatalogSql("UPDATE variants SET visible=0 WHERE id='sku-01'", [], shop);
  const input = {
    selection: { type: "ids", ids: [refs.items[0].id] },
    offer: {
      goal: "next",
      kind: "automatic",
      discount: { type: "percent", value: 500 },
      scope: { type: "variants", ids: ["sku-01"] },
      minimumMinor: 0,
      throughDate: null,
    },
  };
  const created = await (
    await postAuth("/api/seller/personal-offers/batches?store=test2", input, seller.headers)
  ).json<{ id: string; failed: number }>();
  expect(created.failed).toBe(1);
  await shopCatalogSql("UPDATE variants SET visible=1 WHERE id='sku-01'", [], shop);
  const key = crypto.randomUUID();
  const retry = () =>
    postAuth(
      `/api/seller/personal-offers/batches/${created.id}/retry?store=test2`,
      {},
      { ...seller.headers, "Idempotency-Key": key },
    );
  const result = await retry();
  expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({ issued: 1, failed: 0 });
  expect((await retry()).status).toBe(200);
  expect(
    await shopCatalogSql(
      "SELECT COUNT(*) AS n FROM personal_issue_batch_items WHERE batch_id=? AND state='issued'",
      [created.id],
      shop,
    ),
  ).toEqual([{ n: 1 }]);
});

it("revokes a batch while reporting used offers separately", async () => {
  const shop = "korzina-demo-test2";
  const seller = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  const snap = JSON.stringify({ ...snapshot, customerName: "Отзыв", customerNameKey: "отзыв" });
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(8971,'telegram:8971',1,'placed','unpaid',?),(8972,'telegram:8972',2,'placed','unpaid',?)",
    [snap, snap],
    shop,
  );
  const list = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("отзыв")}`, seller.headers)
  ).json<{ items: { id: string }[] }>();
  const input = {
    selection: { type: "ids", ids: list.items.map((x) => x.id) },
    offer: {
      goal: "next",
      kind: "automatic",
      discount: { type: "percent", value: 500 },
      scope: { type: "all" },
      minimumMinor: 0,
      throughDate: null,
    },
  };
  const batch = await (await postAuth("/api/seller/personal-offers/batches?store=test2", input, seller.headers)).json<{
    id: string;
    issued: number;
  }>();
  expect(batch.issued).toBe(2);
  const rows = (await shopCatalogSql(
    "SELECT l.offer_id AS id,l.customer FROM personal_offer_links l JOIN personal_issue_batch_items b ON b.offer_id=l.offer_id WHERE b.batch_id=? ORDER BY l.customer",
    [batch.id],
    shop,
  )) as { id: string; customer: string }[];
  await shopCatalogSql(
    "INSERT INTO promo_uses(order_number,offer_id,customer,amount_minor) VALUES(8971,?,?,5000)",
    [rows[0].id, rows[0].customer],
    shop,
  );
  const result = await postAuth(
    `/api/seller/personal-offers/batches/${batch.id}/revoke?store=test2`,
    {},
    seller.headers,
  );
  expect(result.status).toBe(200);
  const revocation = await result.json<{ id: string }>();
  expect(revocation).toMatchObject({ revoked: 1, failed: 1, pending: 0 });
  const retried = await postAuth(
    `/api/seller/personal-offers/batch-revocations/${revocation.id}/retry?store=test2`,
    {},
    seller.headers,
  );
  expect(await retried.json()).toMatchObject({ revoked: 1, failed: 1, pending: 0 });
  expect(
    await shopCatalogSql(
      "SELECT COUNT(*) AS n FROM personal_offer_events WHERE offer_id=? AND event='revoked'",
      [rows[1].id],
      shop,
    ),
  ).toEqual([{ n: 1 }]);
});

it("keeps guests in an explicit all selection and reports they cannot receive an offer", async () => {
  const shop = "korzina-demo-test2";
  const seller = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  const snap = JSON.stringify({ ...snapshot, customerName: "Все", customerNameKey: "все" });
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(8981,'telegram:8981',1,'placed','unpaid',?),(8982,'guest:8982',2,'placed','unpaid',?)",
    [snap, snap],
    shop,
  );
  const input = {
    selection: { type: "all", inactiveDays: null, query: "все" },
    offer: {
      goal: "next",
      kind: "automatic",
      discount: { type: "percent", value: 500 },
      scope: { type: "all" },
      minimumMinor: 0,
      throughDate: null,
    },
  };
  const result = await postAuth("/api/seller/personal-offers/batches?store=test2", input, seller.headers);
  expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({ issued: 1, failed: 1, pending: 0, total: 2 });
});
