import { beforeAll, beforeEach, expect, it } from "vitest";
import { getAuth } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { buy, customer, getQuote, setupCheckout } from "./testing";

beforeAll(setupPlatform);
beforeEach(setupCheckout);

it("CART-CLARITY П7/А9–А10: новый заказ после самовывоза и повтор старого checkout", async () => {
  const cookie = await customer("sku-01");
  const quote = await getQuote(cookie);
  const key = crypto.randomUUID();
  const input = { quoteRevision: quote.quoteRevision, payment: "cash" };
  expect((await buy("checkout", input, cookie, key)).status).toBe(201);
  const read = async () =>
    (await getAuth("/api/receiving?shop=lavka", { Cookie: cookie })).json<{
      revision: number;
      effectiveMode: string;
    }>();
  const next = await read();
  expect(next).toMatchObject({ effectiveMode: "delivery", receiving: null });
  expect(
    (await buy("receiving", { expectedRevision: next.revision, receiving: { mode: "pickup" } }, cookie)).status,
  ).toBe(200);
  expect((await buy("checkout", input, cookie, key)).status).toBe(201);
  expect(await read()).toMatchObject({ effectiveMode: "pickup", explicitMode: "pickup" });
});

it("BUG-040: delivery address remains selected after checkout, reload and a new cart; snapshots and other buyers stay separate", async () => {
  await catalogSql("UPDATE variants SET stock=10 WHERE id='sku-01'");
  const address = { mode: "delivery", address: "Учебный дом BUG-040", apartment: "4", comment: "Позвоните" };
  const cookie = await customer("sku-01", address);
  const quote = await getQuote(cookie);
  const command = { quoteRevision: quote.quoteRevision, payment: "cash" };
  const key = crypto.randomUUID();
  const response = await buy("checkout", command, cookie, key);
  expect(response.status).toBe(201);
  const order = await response.json();
  const read = () => getAuth("/api/receiving?shop=lavka", { Cookie: cookie });
  for (let i = 0; i < 2; i++) {
    expect(await (await read()).json()).toMatchObject({
      receiving: address,
      lastUsedAddress: address,
      time: null,
      savedAddresses: [address],
    });
  }
  const state = await (await getAuth("/api/cart?shop=lavka", { Cookie: cookie })).json<{ revision: number }>();
  const add = await buy("cart", { variantId: "sku-01", quantity: 1, expectedRevision: state.revision }, cookie);
  expect(add.status, await add.text()).toBe(200);
  expect(await getQuote(cookie)).toMatchObject({ receiving: address });
  const stranger = await customer("sku-02");
  expect(await (await getAuth("/api/receiving?shop=lavka", { Cookie: stranger })).json()).toMatchObject({
    receiving: { mode: "pickup" },
    savedAddresses: [],
  });
  expect(await (await getAuth("/api/receiving?shop=test2", { Cookie: cookie })).json()).toMatchObject({
    receiving: null,
    savedAddresses: [],
  });
  expect(await (await buy("checkout", command, cookie, key)).json()).toEqual(order);
});
