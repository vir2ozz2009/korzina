import { beforeAll, expect, it } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { add, cart, post, purchase, select, setup, state } from "./testing";

beforeAll(setupPlatform);
it("BUG-033: disable keeps only the lawfully issued next-order discount; consuming it restores full new-cart price", async () => {
  const f = await setup(1513301);
  await add(f.headers);
  await select(f.headers);
  await purchase(f.headers);
  await add(f.headers);
  await purchase(f.headers);
  const issued = (await state(f.headers)).offer;
  expect(issued?.rateBps).toBe(500);
  expect((await post("regular-orders/disable", {}, f.headers)).status).toBe(200);
  expect(await state(f.headers)).toMatchObject({ enabled: false, offer: issued });
  await add(f.headers);
  const lawful = await cart(f.headers);
  expect(lawful).toMatchObject({
    totalMinor: 95000,
    adjustments: [expect.objectContaining({ source: "regular", amount: -5000 })],
  });
  const order = await purchase(f.headers);
  expect(order.order.totalMinor).toBe(95000);
  await add(f.headers);
  const next = await cart(f.headers);
  expect(next.totalMinor).toBe(100000);
  expect(next.adjustments.some((part) => part.source === "regular")).toBe(false);
  expect((await state(f.headers)).offer).toBeNull();
});
it("BUG-033: disable before any issue never creates a discount", async () => {
  const f = await setup(1513302);
  await add(f.headers);
  await select(f.headers);
  await purchase(f.headers);
  expect((await state(f.headers)).offer).toBeNull();
  expect((await post("regular-orders/disable", {}, f.headers)).status).toBe(200);
  await add(f.headers);
  const next = await cart(f.headers);
  expect(next.totalMinor).toBe(100000);
  expect(next.adjustments.some((part) => part.source === "regular")).toBe(false);
  expect(
    await catalogSql(
      "SELECT COUNT(*) AS count FROM personal_offer_links WHERE customer=? AND source='regular'",
      f.subject,
    ),
  ).toEqual([{ count: 0 }]);
});
