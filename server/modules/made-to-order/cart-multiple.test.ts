import { beforeAll, expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { ApplicationHistory } from "../../../src/shared/contracts/made-to-order";
import { getAuth, postAuth } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { setupCheckout } from "../checkout/testing";
import { applicationFixture, applicationProduct } from "./testing";

beforeAll(setupPlatform);
it("А-04/05/07: два разных предложения и обычный товар оформляются одним атомарным заказом", async () => {
  await setupCheckout();
  const f = await applicationFixture(),
    second = await applicationProduct(),
    ordinary = await applicationProduct(false);
  const first = await (await f.offer()).json<{ id: string }>();
  const created = await (
    await postAuth("/api/applications?shop=lavka", { productId: second.id, text: "Второй торт" }, f.buyer.headers)
  ).json<{ id: string }>();
  const state = await (
    await getAuth(`/api/applications/${created.id}?shop=lavka`, f.buyer.headers)
  ).json<ApplicationHistory>();
  const offered = await (
    await postAuth(
      `/api/seller/applications/${created.id}/offer?store=lavka`,
      { expectedRevision: state.revision, amountMinor: 350000, description: "Другой торт" },
      f.seller.headers,
    )
  ).json<{ id: string }>();
  await catalogSql("UPDATE variants SET stock=3 WHERE id=?", ordinary.variant);
  let revision = 0;
  for (const variantId of [`offer:${first.id}`, `offer:${offered.id}`, ordinary.variant]) {
    const response = await postAuth(
      "/api/cart?shop=lavka",
      { variantId, quantity: 1, expectedRevision: revision },
      f.buyer.headers,
    );
    expect(response.status).toBe(200);
    revision = (await response.json<Cart>()).revision;
  }
  expect(
    (
      await postAuth(
        "/api/receiving?shop=lavka",
        { receiving: { mode: "pickup" }, expectedRevision: revision, complete: true },
        f.buyer.headers,
      )
    ).status,
  ).toBe(200);
  const quote = await (await postAuth("/api/quote?shop=lavka", {}, f.buyer.headers)).json<{ quoteRevision: string }>();
  const placed = await postAuth(
    "/api/checkout?shop=lavka",
    { quoteRevision: quote.quoteRevision, payment: "cash" },
    f.buyer.headers,
  );
  expect(placed.status).toBe(201);
  const order = await placed.json<{ number: number }>();
  expect(await catalogSql("SELECT used_order FROM application_offers WHERE id IN (?,?)", first.id, offered.id)).toEqual(
    [{ used_order: order.number }, { used_order: order.number }],
  );
  expect((await f.history()).currentOrder).toBe(order.number);
  expect(
    (await postAuth(`/api/orders/${order.number}/cancel?shop=lavka`, { expectedVersion: 0 }, f.buyer.headers)).status,
  ).toBe(200);
  expect((await f.history()).offerId).toBeNull();
  expect((await getAuth(`/api/applications/${created.id}?shop=lavka`, f.buyer.headers)).status).toBe(200);
  expect((await catalogSql("SELECT stock FROM variants WHERE id=?", ordinary.variant))[0]?.stock).toBe(3);
});
