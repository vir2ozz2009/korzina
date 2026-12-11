import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { cartTotals } from "../../../src/shared/cart-totals";
import type { Cart, CartAdjustment } from "../../../src/shared/contracts/cart";
import type { CompositionQuote } from "../../../src/shared/contracts/order-changes";
import { postAuth, sellerFixture } from "../../testing/auth";
import { snapshot as base } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { catalogRequest, catalogStub } from "../catalog/testing";
import { calculateCashback } from "./calculate";
import { encodeCashbackJson } from "./encoding";
import { reserveCashback } from "./ledger";

beforeAll(setupPlatform);
it("КБ-17: уменьшение 2+1 и скидки на обычный остаток сохраняет обычную единицу90 вместо групповой100", async () => {
  await (await catalogRequest("live?ids=sku-01")).arrayBuffer();
  const seller = await sellerFixture("korzina-demo-lavka");
  await runInDurableObject(catalogStub(), (_instance, ctx) =>
    ctx.storage.transactionSync(() => {
      const adjustments: CartAdjustment[] = [
        {
          kind: "promotion",
          sourceId: "gift",
          label: "2+1",
          amount: -10000,
          groups: { type: "gift", count: 1, possible: 1 },
          allocations: [
            {
              variantId: "sku-01",
              amount: 10000,
              gifts: 1,
              units: [
                { quantity: 1, paidMinor: 0 },
                { quantity: 2, paidMinor: 10000 },
              ],
            },
          ],
        },
        {
          kind: "promotion",
          sourceId: "ordinary",
          label: "10% на остаток",
          amount: -1000,
          allocations: [{ variantId: "sku-01", amount: 1000 }],
        },
      ];
      const line = {
        image: null,
        variantId: "sku-01",
        productId: "product-01",
        name: "Томаты",
        unit: "шт",
        quantity: 4,
        priceMinor: 10000,
        totalMinor: 29000,
        stock: null,
        available: true,
      };
      const cart: Cart = { revision: 0, currency: "RUB", ...cartTotals([line]), adjustments, totalMinor: 29000 };
      const calculated = calculateCashback(cart, { rateBps: 500, limitBps: 2000 }, 0);
      expect(calculated.units.map(({ goodsMinor }) => goodsMinor)).toEqual([0, 10000, 10000, 9000]);
      expect(calculated.units.map(({ promotionGroup }) => promotionGroup)).toEqual([true, true, true, undefined]);
      const cashback = { ...calculated, mode: "earn" as const };
      const snapshot = {
        ...base,
        currency: "RUB",
        telegramLinked: true,
        cashback,
        adjustments,
        lines: [{ ...base.lines[0], quantity: 4, priceMinor: 10000, totalMinor: 29000, promoSavingsMinor: 11000 }],
        itemsMinor: 29000,
        totalMinor: 29000,
        itemsBeforeDiscountMinor: 40000,
      };
      ctx.storage.sql.exec(
        "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(1,'telegram:444',?,'accepted','unpaid',?)",
        Date.now(),
        encodeCashbackJson(snapshot),
      );
      reserveCashback(ctx.storage, "telegram:444", 1, cashback, "RUB");
    }),
  );
  const response = await postAuth(
    "/api/seller/orders/1/composition/quote?store=lavka",
    { expectedVersion: 0, edits: [{ kind: "unavailable", lineId: "sku-01", quantity: 1 }] },
    seller.headers,
  );
  expect(response.status).toBe(200);
  const quote = await response.json<CompositionQuote>();
  expect(quote.lines[0].after).toMatchObject({ quantity: 1, totalMinor: 9000, promoSavingsMinor: 1000 });
  expect(quote.totals.currentMinor).toBe(9000);
});
