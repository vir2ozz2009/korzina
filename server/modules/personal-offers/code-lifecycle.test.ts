import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import { newToken, tokenHash } from "../../auth/tokens";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);

it("issues a personal code, applies it to its buyer and reprices the cart after revocation", async () => {
  const shop = "korzina-demo-test2";
  const subject = "telegram:98601";
  const owner = await sellerFixture(shop);
  const token = newToken();
  const buyer = { Authorization: `Bearer ${token}` };
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES(?,?,'telegram',?)",
    [await tokenHash(token), subject, Date.now() + 60000],
    shop,
  );
  await shopCatalogSql(
    "UPDATE variants SET price_minor=100000,old_price_minor=NULL,stock=10,visible=1 WHERE id='sku-01'",
    [],
    shop,
  );
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,?,?,?)",
    [
      98601,
      subject,
      1000,
      "placed",
      "unpaid",
      JSON.stringify({ ...snapshot, customerName: "Кодтест", customerNameKey: "кодтест" }),
    ],
    shop,
  );
  const customers = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("кодтест")}`, owner.headers)
  ).json<{ items: { id: string }[] }>();
  const issuedResponse = await postAuth(
    "/api/seller/personal-offers?store=test2",
    {
      recipientId: customers.items[0].id,
      goal: "next",
      kind: "code",
      discount: { type: "fixed", value: 5000 },
      scope: { type: "all" },
      minimumMinor: 0,
      throughDate: null,
    },
    { ...owner.headers, "Idempotency-Key": crypto.randomUUID() },
  );
  expect(issuedResponse.status).toBe(200);
  const issued = await issuedResponse.json<{ id: string; revision: number; terms: { code: string } }>();
  expect(issued.terms.code).toBeTruthy();
  const general = await (await getAuth("/api/seller/promotions?store=test2", owner.headers)).json<{
    offers: { id: string; personalListing?: { recipientName: string } }[];
  }>();
  expect(general.offers.find((offer) => offer.id === issued.id)?.personalListing?.recipientName).toBe("Кодтест");
  const personal = await (await getAuth("/api/seller/promotions?store=test2&kind=personal", owner.headers)).json<{
    offers: { id: string; personalListing?: { recipientName: string } }[];
  }>();
  expect(personal.offers.some((offer) => offer.id === issued.id)).toBe(true);
  expect(personal.offers.every((offer) => !!offer.personalListing)).toBe(true);
  const filtered = await (
    await getAuth(`/api/seller/promotions?store=test2&kind=personal&customerId=${customers.items[0].id}`, owner.headers)
  ).json<{ offers: { id: string }[] }>();
  expect(filtered.offers.map((offer) => offer.id)).toContain(issued.id);
  const different = await (
    await getAuth("/api/seller/promotions?store=test2&kind=personal&customerId=missing", owner.headers)
  ).json<{ offers: { id: string }[] }>();
  expect(different.offers).toHaveLength(0);
  const searched = await (
    await getAuth(
      `/api/seller/promotions?store=test2&kind=personal&customerQuery=${encodeURIComponent("кодтест")}`,
      owner.headers,
    )
  ).json<{ offers: { id: string }[] }>();
  expect(searched.offers.map((offer) => offer.id)).toContain(issued.id);
  const missing = await (
    await getAuth(
      `/api/seller/promotions?store=test2&kind=personal&customerQuery=${encodeURIComponent("другой")}`,
      owner.headers,
    )
  ).json<{ offers: { id: string }[] }>();
  expect(missing.offers).toHaveLength(0);
  await shopCatalogSql("UPDATE promo_offers SET ends_at=? WHERE id=?", [Date.now() - 1000, issued.id], shop);
  const expiredList = await (await getAuth("/api/seller/promotions?store=test2&status=expired", owner.headers)).json<{
    offers: { id: string }[];
  }>();
  expect(expiredList.offers.map((offer) => offer.id)).toContain(issued.id);
  await shopCatalogSql("UPDATE promo_offers SET ends_at=NULL WHERE id=?", [issued.id], shop);
  await shopCatalogSql(
    "INSERT INTO promo_uses(order_number,offer_id,customer,amount_minor) VALUES(98601,?,?,5000)",
    [issued.id, subject],
    shop,
  );
  const usedList = await (await getAuth("/api/seller/promotions?store=test2&status=used", owner.headers)).json<{
    offers: { id: string }[];
  }>();
  expect(usedList.offers.map((offer) => offer.id)).toContain(issued.id);
  await shopCatalogSql("DELETE FROM promo_uses WHERE order_number=98601 AND offer_id=?", [issued.id], shop);
  const send = (body: object) =>
    postAuth("/api/cart?shop=test2", body, { ...buyer, "Idempotency-Key": crypto.randomUUID() });
  const added = await (await send({ variantId: "sku-01", quantity: 1, expectedRevision: 0 })).json<Cart>();
  expect(added.totalMinor).toBe(100000);
  const appliedResponse = await send({
    promoAction: "apply",
    code: issued.terms.code,
    expectedRevision: added.revision,
  });
  expect(appliedResponse.status).toBe(200);
  expect((await appliedResponse.json<Cart>()).totalMinor).toBe(95000);
  const revoked = await postAuth(
    `/api/seller/personal-offers/${issued.id}/revoke?store=test2`,
    { expectedRevision: issued.revision },
    { ...owner.headers, "Idempotency-Key": crypto.randomUUID() },
  );
  expect(revoked.status).toBe(200);
  const revokedListResponse = await getAuth(
    "/api/seller/promotions?store=test2&kind=personal&status=revoked",
    owner.headers,
  );
  expect(revokedListResponse.status).toBe(200);
  const revokedList = await revokedListResponse.json<{ offers: { id: string }[] }>();
  expect(revokedList.offers.map((offer) => offer.id)).toContain(issued.id);
  const repriced = await getAuth("/api/cart?shop=test2", buyer);
  expect(repriced.status).toBe(200);
  expect((await repriced.json<Cart>()).totalMinor).toBe(100000);
});
