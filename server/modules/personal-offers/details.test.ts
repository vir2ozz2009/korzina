import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("shows a personal offer and hides order references from managers without orders permission", async () => {
  const shop = "korzina-demo-test2";
  const owner = await sellerFixture(shop);
  const manager = await sellerFixture(shop, "employee", []);
  const ordersOnly = await sellerFixture(shop, "employee", ["orders"]);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE shop_id=? AND account_id=?")
    .bind(shop, manager.accountId)
    .run();
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE shop_id=? AND account_id=?")
    .bind(shop, ordersOnly.accountId)
    .run();
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(9501,'telegram:9501',1,'placed','unpaid',?)",
    [JSON.stringify({ ...snapshot, customerName: "История", customerNameKey: "история" })],
    shop,
  );
  const people = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("история")}`, owner.headers)
  ).json<{ items: { id: string }[] }>();
  const input = {
    recipientId: people.items[0].id,
    goal: "next",
    kind: "automatic",
    discount: { type: "percent", value: 500 },
    scope: { type: "all" },
    minimumMinor: 0,
    throughDate: null,
  };
  const offer = await (await postAuth("/api/seller/personal-offers?store=test2", input, owner.headers)).json<{
    id: string;
  }>();
  const scoped = await (
    await postAuth(
      "/api/seller/personal-offers?store=test2",
      { ...input, scope: { type: "variants", ids: ["sku-01"] } },
      owner.headers,
    )
  ).json<{ id: string }>();
  const expectedScope = (await shopCatalogSql(
    "SELECT p.name || ' · ' || v.name AS name FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id='sku-01'",
    [],
    shop,
  )) as { name: string }[];
  const scopedDetail = await (
    await getAuth(`/api/seller/personal-offers/${scoped.id}?store=test2`, manager.headers)
  ).json();
  expect(scopedDetail).toMatchObject({ scopeNames: [expectedScope[0].name] });
  const product = (await shopCatalogSql(
    "SELECT p.id,p.name,p.category_id AS categoryId,c.name AS categoryName FROM products p JOIN categories c ON c.id=p.category_id WHERE p.id='product-01'",
    [],
    shop,
  )) as { id: string; name: string; categoryId: string; categoryName: string }[];
  for (const entry of [
    { type: "products", id: product[0].id, name: product[0].name },
    { type: "categories", id: product[0].categoryId, name: product[0].categoryName },
  ]) {
    const result = await (
      await postAuth(
        "/api/seller/personal-offers?store=test2",
        { ...input, scope: { type: entry.type, ids: [entry.id] } },
        owner.headers,
      )
    ).json<{ id: string }>();
    const detail = await (
      await getAuth(`/api/seller/personal-offers/${result.id}?store=test2`, manager.headers)
    ).json();
    expect(detail).toMatchObject({ scopeNames: [entry.name] });
  }
  await env.PLATFORM.prepare("UPDATE feature_overrides SET enabled=0 WHERE shop_id=? AND key='promotions'")
    .bind(shop)
    .run();
  const disabledDetail = await getAuth(`/api/seller/personal-offers/${scoped.id}?store=test2`, manager.headers);
  expect(disabledDetail.status).toBe(200);
  expect(await disabledDetail.json()).toMatchObject({ scopeNames: [expectedScope[0].name] });
  await env.PLATFORM.prepare("UPDATE feature_overrides SET enabled=1 WHERE shop_id=? AND key='promotions'")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "INSERT INTO promo_uses(order_number,offer_id,customer,amount_minor,event_id) VALUES(9501,?,'telegram:9501',5000,'opaque-event')",
    [offer.id],
    shop,
  );
  const detail = await getAuth(`/api/seller/personal-offers/${offer.id}?store=test2`, manager.headers);
  expect(detail.status).toBe(200);
  expect(await detail.json()).toMatchObject({
    id: offer.id,
    recipientId: input.recipientId,
    status: "used",
    currency: "VND",
  });
  const events = await getAuth(`/api/seller/personal-offers/${offer.id}/events?store=test2`, manager.headers);
  expect(events.status).toBe(200);
  const body = await events.json();
  expect(JSON.stringify(body)).not.toContain("9501");
  expect(JSON.stringify(body)).toContain("used");
  expect(body).toMatchObject({
    items: expect.arrayContaining([expect.objectContaining({ type: "issued", offerRevision: 1 })]),
  });
  expect(body).toMatchObject({
    items: expect.arrayContaining([expect.objectContaining({ type: "used", offerRevision: 1 })]),
  });
  expect(JSON.stringify(body)).not.toContain("orderTotalMinor");
  const ordersOnlyEvents = await (
    await getAuth(`/api/seller/personal-offers/${offer.id}/events?store=test2`, ordersOnly.headers)
  ).json();
  expect(JSON.stringify(ordersOnlyEvents)).toContain("9501");
  expect(JSON.stringify(ordersOnlyEvents)).not.toContain("orderTotalMinor");
  const ownerEvents = await (
    await getAuth(`/api/seller/personal-offers/${offer.id}/events?store=test2`, owner.headers)
  ).json();
  await shopCatalogSql(
    "UPDATE promo_uses SET released_at=? WHERE order_number=9501 AND offer_id=?",
    [Date.now() + 1000, offer.id],
    shop,
  );
  const restoredEvents = await (
    await getAuth(`/api/seller/personal-offers/${offer.id}/events?store=test2`, owner.headers)
  ).json();
  expect(restoredEvents).toMatchObject({
    items: expect.arrayContaining([expect.objectContaining({ type: "restored", offerRevision: 1 })]),
  });
  expect(ownerEvents).toMatchObject({
    items: expect.arrayContaining([
      expect.objectContaining({ type: "used", orderRef: 9501, orderTotalMinor: 49000, orderCurrency: "VND" }),
    ]),
  });
  const revoked = await postAuth(
    `/api/seller/personal-offers/${offer.id}/revoke?store=test2`,
    { expectedRevision: 1 },
    owner.headers,
  );
  expect(revoked.status).toBe(200);
  const afterRevoke = await (
    await getAuth(`/api/seller/personal-offers/${offer.id}/events?store=test2`, owner.headers)
  ).json();
  expect(afterRevoke).toMatchObject({
    items: expect.arrayContaining([
      expect.objectContaining({ type: "revoked", offerRevision: 2 }),
      expect.objectContaining({ type: "restored", offerRevision: 2 }),
    ]),
  });
});
