import { expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { OrderResult } from "../../../src/shared/contracts/checkout";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { catalogSql } from "../catalog/testing";
import { buy, getQuote } from "../checkout/testing";
import { buyer } from "./checkout.testing";

it.each(["code", "automatic"] as const)(
  "B1-CB-01/КБ-06/08: %s10%, списание180, доставка100; снимок и повтор",
  async (kind) => {
    const seller = await sellerFixture("korzina-demo-lavka");
    const promotion = await postAuth(
      "/api/seller/promotions?store=lavka",
      {
        action: "publish",
        revision: 0,
        terms: {
          name: "B1 код 10%",
          kind,
          ...(kind === "code" && { code: "B1CB10" }),
          confirmed: false,
          discount: { type: "percent", value: 1000 },
          scope: { type: "all" },
        },
      },
      seller.headers,
    );
    expect(promotion.status).toBe(200);
    await catalogSql(
      "UPDATE settings SET value=? WHERE key='fulfillment'",
      JSON.stringify({
        delivery: { mode: "text", tariff: { kind: "fixed", feeMinor: 10000 } },
        requiredDetails: [],
      }),
    );
    await catalogSql(
      "UPDATE settings SET value=json_set(value,'$.pickup',json(?)) WHERE key='fulfillment'",
      JSON.stringify({ address: "Учебный магазин", hours: "09:00–20:00" }),
    );
    const { subject, cookie } = await buyer(35000);
    const command = async (input: object) => {
      const current = await (await getAuth("/api/cart?shop=lavka", { Cookie: cookie })).json<Cart>();
      const r = await buy("cart", { ...input, expectedRevision: current.revision }, cookie);
      expect(r.status).toBe(200);
      return r.json<Cart>();
    };
    let cart =
      kind === "code"
        ? await command({ promoAction: "apply", code: "B1CB10" })
        : await (await getAuth("/api/cart?shop=lavka", { Cookie: cookie })).json<Cart>();
    expect(cart).toMatchObject({
      totalMinor: 90000,
      ...(kind === "code" && { promo: { code: "B1CB10", reason: "applied" } }),
      cashback: { maximumMinor: 18000 },
    });
    const receiving = await buy(
      "receiving",
      { receiving: { mode: "delivery", address: "Учебная, 1" }, expectedRevision: cart.revision, complete: true },
      cookie,
    );
    expect(receiving.status).toBe(200);
    cart = await command({ cashback: { mode: "spend", amountMinor: null, withoutDiscounts: false } });
    expect(cart).toMatchObject({
      totalMinor: 72000,
      ...(kind === "code" && { promo: { code: "B1CB10", reason: "applied" } }),
      cashback: { spendMinor: 18000, earnMinor: 0 },
    });
    const accumulating = await command({ cashback: { mode: "earn", amountMinor: null, withoutDiscounts: false } });
    expect(accumulating).toMatchObject({
      totalMinor: 90000,
      ...(kind === "code" && { promo: { code: "B1CB10", reason: "applied" } }),
      cashback: { spendMinor: 0, earnMinor: 4500 },
    });
    await command({ cashback: { mode: "spend", amountMinor: null, withoutDiscounts: false } });
    const quote = await getQuote(cookie);
    expect(quote).toMatchObject({
      totalMinor: 82000,
      deliveryMinor: 10000,
      cashback: {
        spendMinor: 18000,
        earnMinor: 0,
        units: [{ goodsMinor: 90000, spendMinor: 18000, moneyMinor: 72000 }],
      },
    });
    const key = crypto.randomUUID(),
      body = { quoteRevision: quote.quoteRevision, payment: "cash" };
    const response = await buy("checkout", body, cookie, key);
    expect(response.status).toBe(201);
    const order = await response.json<OrderResult>();
    expect(order).toMatchObject({
      totalMinor: 82000,
      cashback: {
        spendMinor: 18000,
        earnMinor: 0,
        units: [{ goodsMinor: 90000, spendMinor: 18000, moneyMinor: 72000 }],
      },
    });
    expect(await (await buy("checkout", body, cookie, key)).json()).toEqual(order);
    expect(
      await catalogSql("SELECT available_minor,reserved_minor FROM cashback_accounts WHERE customer=?", subject),
    ).toEqual([{ available_minor: 17000, reserved_minor: 18000 }]);
  },
);
