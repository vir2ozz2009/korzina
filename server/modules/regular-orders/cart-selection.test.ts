import { beforeAll, expect, it } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { add, cart, purchase, select, setup, state } from "./testing";

beforeAll(setupPlatform);

it("BUG-001: empty cart clears only the draft; subscribed buyers keep reminders and an issued discount", async () => {
  const f = await setup(15199);
  await add(f.headers);
  await select(f.headers, 14);
  await add(f.headers, "sku-01", 2);
  expect((await state(f.headers)).selection?.period).toBe(14);
  await add(f.headers, "sku-01", 0);
  expect((await state(f.headers)).selection).toBeNull();
  await add(f.headers);
  expect((await state(f.headers)).selection).toBeNull();
  await select(f.headers);
  await purchase(f.headers);
  await add(f.headers);
  const ordinary = await purchase(f.headers); // Existing subscription issues its next-order discount.
  expect(ordinary.order.regular).not.toBe(true);
  await add(f.headers);
  const before = await state(f.headers);
  expect(before).toMatchObject({ enabled: true, selection: null, offer: { rateBps: 500 } });
  const subscriptionBefore = await catalogSql("SELECT * FROM regular_subscriptions WHERE customer=?", f.subject);
  await select(f.headers, 30);
  await add(f.headers, "sku-01", 0);
  expect(await state(f.headers)).toMatchObject({ ...before, cartRevision: expect.any(Number) });
  expect(await catalogSql("SELECT * FROM regular_subscriptions WHERE customer=?", f.subject)).toEqual(
    subscriptionBefore,
  );
  await add(f.headers);
  expect((await state(f.headers)).selection).toBeNull();
  expect((await cart(f.headers)).totalMinor).toBe(95000);
  await select(f.headers, 14);
  expect((await state(f.headers)).selection?.period).toBe(14);
});
