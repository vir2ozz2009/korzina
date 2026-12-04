import { env } from "cloudflare:workers";
import { expect } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { OrderResult, QuoteResponse } from "../../../src/shared/contracts/checkout";
import type { RegularState } from "../../../src/shared/contracts/regular-orders";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setShopBot } from "../../testing/shop-bot";
import { catalogSql } from "../catalog/testing";
import { setupCheckout } from "../checkout/testing";
import { buyer } from "../favorite-product/testing";
import { countdown } from "./service";
export const shop = "korzina-demo-lavka",
  zone = "Asia/Ho_Chi_Minh";
export const get = (path: string, headers?: HeadersInit) => getAuth(`/api/${path}?shop=lavka`, headers);
export const post = (path: string, input: object, headers?: HeadersInit, key = crypto.randomUUID()) =>
  postAuth(`/api/${path}?shop=lavka`, input, { ...headers, "Idempotency-Key": key });
export async function setup(id: number) {
  await catalogSql("DELETE FROM regular_subscriptions");
  await catalogSql("DELETE FROM settings WHERE key='regular_program'");
  await catalogSql("DELETE FROM order_notification_outbox WHERE kind='regular'");
  await setupCheckout();
  await setShopBot(env.PLATFORM, shop, "91234");
  const owner = await sellerFixture(shop),
    headers = await buyer(id);
  expect(
    (
      await postAuth(
        "/api/seller/regular-orders?store=lavka",
        { active: true, rateBps: 500, expectedVersion: 0 },
        owner.headers,
      )
    ).status,
  ).toBe(200);
  await catalogSql("UPDATE variants SET price_minor=100000,old_price_minor=NULL,stock=100,visible=1 WHERE id='sku-01'");
  return { owner, headers, subject: `telegram:${id}` };
}
export async function cart(headers: HeadersInit) {
  return (await get("cart", headers)).json<Cart>();
}
export async function add(headers: HeadersInit, variantId = "sku-01", quantity = 1) {
  const c = await cart(headers);
  const response = await post("cart", { variantId, quantity, expectedRevision: c.revision }, headers);
  expect(response.status).toBe(200);
  return response.json<Cart>();
}
export async function state(headers: HeadersInit) {
  return (await get("regular-orders", headers)).json<RegularState>();
}
export async function select(headers: HeadersInit, period: 7 | 14 | 30 = 7) {
  const s = await state(headers),
    c = await cart(headers);
  const response = await post(
    "regular-orders/cart",
    { period, expectedVersion: s.version, expectedRevision: c.revision, programVersion: s.program.version },
    headers,
  );
  expect(response.status).toBe(200);
}
export async function purchase(headers: HeadersInit, key = crypto.randomUUID()) {
  const c = await cart(headers);
  expect(
    (await post("receiving", { receiving: { mode: "pickup" }, expectedRevision: c.revision, complete: true }, headers))
      .status,
  ).toBe(200);
  const q = await post("quote", {}, headers);
  expect(q.status).toBe(200);
  const quote = await q.json<QuoteResponse>();
  const response = await post("checkout", { quoteRevision: quote.quoteRevision, payment: "cash" }, headers, key);
  expect(response.status).toBe(201);
  return { order: await response.json<OrderResult>(), quote, key };
}
export async function clock(subject: string, created: string) {
  await catalogSql(
    "UPDATE regular_subscriptions SET last_created=?,due_at=? WHERE customer=?",
    Date.parse(created),
    countdown(Date.parse(created), 7, zone).at,
    subject,
  );
}
