import { beforeAll, expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { QuoteResponse } from "../../../src/shared/contracts/checkout";
import { getAuth, postAuth } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { setupCheckout } from "../checkout/testing";
import { applicationFixture } from "./testing";

beforeAll(setupPlatform);
it("А-08/09: цена предложения сохраняется, списание кэшбэка частичное; отмена возвращает исходные доли один раз", async () => {
  await setupCheckout();
  await catalogSql("UPDATE catalog_state SET currency='RUB' WHERE id=1");
  await catalogSql(
    "INSERT OR REPLACE INTO settings(key,value) VALUES('cashback_program',?)",
    JSON.stringify({
      revision: 1,
      publishedRevision: 1,
      status: "active",
      draft: null,
      published: { rateBps: 500, limitBps: 2000 },
    }),
  );
  const f = await applicationFixture();
  await catalogSql(
    "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',100000)",
    f.buyer.subject,
  );
  const offer = await (await f.offer()).json<{ id: string }>();
  const write = (path: string, body: object, key = crypto.randomUUID()) =>
    postAuth(`/api/${path}?shop=lavka`, body, { ...f.buyer.headers, "Idempotency-Key": key });
  const cart = await (
    await write("cart", { variantId: `offer:${offer.id}`, quantity: 1, expectedRevision: 0 })
  ).json<Cart>();
  expect(cart.cashback?.earnMinor).toBe(16000);
  const spentResponse = await write("cart", {
    cashback: { mode: "spend", amountMinor: 64000, withoutDiscounts: false },
    expectedRevision: cart.revision,
  });
  expect(spentResponse.status).toBe(200);
  const spent = await spentResponse.json<Cart>();
  expect(spent.totalMinor).toBe(256000);
  expect(spent.cashback?.earnMinor).toBe(0);
  expect(
    (await write("receiving", { receiving: { mode: "pickup" }, expectedRevision: spent.revision, complete: true }))
      .status,
  ).toBe(200);
  const quote = await (await write("quote", {})).json<QuoteResponse>();
  expect(quote.lines[0]).toMatchObject({
    priceMinor: 320000,
    totalMinor: 256000,
    quantity: 1,
    offer: { offerId: offer.id },
  });
  const placed = await write("checkout", { quoteRevision: quote.quoteRevision, payment: "cash" });
  expect(placed.status).toBe(201);
  const { number } = await placed.json<{ number: number }>();
  const cancelKey = crypto.randomUUID(),
    cancel = () => write(`orders/${number}/cancel`, { expectedVersion: 0 }, cancelKey);
  expect((await cancel()).status).toBe(200);
  expect((await cancel()).status).toBe(200);
  expect(
    (
      await catalogSql("SELECT available_minor,reserved_minor FROM cashback_accounts WHERE customer=?", f.buyer.subject)
    )[0],
  ).toEqual({ available_minor: 100000, reserved_minor: 0 });
  expect((await f.history()).offerId).toBeNull();
  const snapshot = await (await getAuth(`/api/orders/${number}?shop=lavka`, f.buyer.headers)).json<{
    lines: { priceMinor: number; unit: string }[];
  }>();
  expect(snapshot.lines[0]).toMatchObject({ priceMinor: 320000, unit: "С ягодами, 2 кг" });
});
