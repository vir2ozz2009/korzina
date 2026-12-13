import { beforeAll, expect, it } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { buyerCompositionFixture } from "./buyer.testing";

beforeAll(setupPlatform);

it.each([0, 40_000, 100_000])(
  "Р5-17/24 BUG-009: перевод1000→1300, подтверждено %i, остаток одинаков после записи/reload/повтора у обеих сторон",
  async (paidMinor) => {
    const order = await buyerCompositionFixture({ payment: "transfer" }, "placed");
    await catalogSql(
      "UPDATE orders SET payment_status='unpaid',fulfillment_state=? WHERE number=?",
      JSON.stringify({ finance: { paidMinor, returnedMinor: 0, waivedMinor: 0, debtOpened: false } }),
      order.number,
    );
    const input = { expectedVersion: 0, edits: [{ kind: "add" as const, variantId: "sku-07", quantity: 2 }] };
    const quote = await order.preview(input);
    const key = crypto.randomUUID();
    const first = await order.save({ ...input, quote: quote.quote }, key);
    expect(first.status, await first.clone().text()).toBe(200);
    const saved = await first.json();
    const repeated = await order.save({ ...input, quote: quote.quote }, key);
    expect(await repeated.json()).toEqual(saved);
    for (const view of [saved, await order.view()])
      expect(view).toMatchObject({ totalMinor: 130_000, debtMinor: 130_000 - paidMinor });
    expect(await order.sellerView()).toMatchObject({
      totalMinor: 130_000,
      balance: { paidMinor, outstandingMinor: 130_000 - paidMinor, debtMinor: 130_000 - paidMinor },
    });
    expect(await catalogSql("SELECT COUNT(*) AS n FROM buyer_order_events WHERE order_number=?", order.number)).toEqual(
      [{ n: 1 }],
    );
  },
);
