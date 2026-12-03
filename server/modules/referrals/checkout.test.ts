import { expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { QuoteResponse } from "../../../src/shared/contracts/checkout";
import { getAuth, postAuth } from "../../testing/auth";
import { catalogSql } from "../catalog/testing";
import { accept, buyer, fixture, get, sellerPath } from "./testing";

it("R05/06/10/20: referral shares A12 quote/checkout/restoration; sale-only purchase rewards while D stays available", async () => {
  const { owner, token, inviter } = await fixture();
  const friend = await buyer(77301);
  await postAuth(
    sellerPath,
    { action: "save", expectedVersion: 1, terms: { discountMinor: 10000, rewardMinor: 30000 } },
    owner.headers,
  );
  expect((await accept(token, friend, undefined, 2)).status).toBe(200);
  await catalogSql("UPDATE variants SET price_minor=50000,old_price_minor=NULL,stock=20,visible=1 WHERE id='sku-01'");
  await catalogSql("UPDATE variants SET price_minor=8000,old_price_minor=10000,stock=20,visible=1 WHERE id='sku-02'");
  await catalogSql(
    "UPDATE settings SET value=? WHERE key='fulfillment'",
    JSON.stringify({ pickup: { address: "Учебный адрес", hours: "09:00–20:00" } }),
  );
  await catalogSql(
    "UPDATE settings SET value=? WHERE key='receiving_schedule'",
    JSON.stringify({ timeZone: "Asia/Ho_Chi_Minh", pickup: { mode: "after_order", days: {} } }),
  );
  await catalogSql(
    "UPDATE settings SET value=? WHERE key='purchase_payment'",
    JSON.stringify({ minimumMinor: 0, methods: ["cash"], instruction: "Тест" }),
  );
  const post = (path: string, body: object, key = crypto.randomUUID()) =>
    postAuth(`/api/${path}?shop=lavka`, body, { ...friend, "Idempotency-Key": key });
  let cart = await (await post("cart", { variantId: "sku-01", quantity: 1, expectedRevision: 0 })).json<Cart>();
  cart = await (await getAuth("/api/cart?shop=lavka", friend)).json<Cart>();
  cart = await (await post("cart", { variantId: "sku-02", quantity: 1, expectedRevision: cart.revision })).json<Cart>();
  expect(cart.totalMinor).toBe(48000);
  expect(cart.adjustments.filter((a) => a.kind === "promotion").map((a) => a.amount)).toEqual([-10000]);
  expect((await post("auth/contact", { phone: "+84912345678", confirmed: true })).status).toBe(200);
  cart = await (await getAuth("/api/cart?shop=lavka", friend)).json<Cart>();
  expect(
    (await post("receiving", { receiving: { mode: "pickup" }, expectedRevision: cart.revision, complete: true }))
      .status,
  ).toBe(200);
  const quote = await (await post("quote", {})).json<QuoteResponse>();
  const placed = await post("checkout", { quoteRevision: quote.quoteRevision, payment: "cash" });
  expect(placed.status).toBe(201);
  const order = await placed.json<{ number: number }>();
  expect((await (await get("", inviter)).json<{ items: { status: string }[] }>()).items[0].status).toBe(
    "Друг оформил заказ",
  );
  const cancelKey = crypto.randomUUID();
  expect((await post(`orders/${order.number}/cancel`, { expectedVersion: 0 }, cancelKey)).status).toBe(200);
  expect((await post(`orders/${order.number}/cancel`, { expectedVersion: 0 }, cancelKey)).status).toBe(200);
  expect((await (await get("", inviter)).json<{ items: { status: string }[] }>()).items[0].status).toBe("Ждём заказ");
  cart = await (await getAuth("/api/cart?shop=lavka", friend)).json<Cart>();
  cart = await (await post("cart", { variantId: "sku-02", quantity: 1, expectedRevision: cart.revision })).json<Cart>();
  expect(cart.totalMinor).toBe(8000);
  expect(cart.adjustments.filter((a) => a.kind === "promotion")).toHaveLength(0);
  const secondQuote = await (await post("quote", {})).json<QuoteResponse>();
  const second = await post("checkout", { quoteRevision: secondQuote.quoteRevision, payment: "cash" });
  expect(second.status).toBe(201);
  const saleOrder = await second.json<{ number: number }>();
  const transition = (input: object) =>
    postAuth(`/api/seller/orders/${saleOrder.number}/transition?store=lavka`, input, owner.headers);
  expect((await transition({ action: "accept", expectedRevision: 0 })).status).toBe(200);
  expect((await transition({ action: "markReady", expectedRevision: 1, confirmIncomplete: true })).status).toBe(200);
  expect((await transition({ action: "markPickedUp", expectedRevision: 2, payment: { method: "debt" } })).status).toBe(
    200,
  );
  expect((await (await get("", inviter)).json<{ items: { status: string }[] }>()).items[0].status).toBe("Ждём заказ");
  expect(
    (await transition({ action: "recordPayment", expectedRevision: 3, method: "cash", amountMinor: 8000 })).status,
  ).toBe(200);
  expect((await (await get("", inviter)).json<{ items: { status: string }[] }>()).items[0].status).toBe(
    "Награда получена",
  );
  expect(
    await catalogSql(
      "SELECT COUNT(*) AS n FROM personal_offer_links l WHERE l.customer='telegram:77301' AND NOT EXISTS(SELECT 1 FROM promo_uses u WHERE u.offer_id=l.offer_id AND u.released_at IS NULL)",
    ),
  ).toEqual([{ n: 1 }]);
});
