import { beforeAll, expect, it, vi } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { buy, getQuote } from "../checkout/testing";
import { favoritePricingFixture as fixture } from "./pricing-fixture";

beforeAll(setupPlatform);
it.each(["read", "edit"])(
  "FIX1 рост 70→80 при календарном окончании автоматики требует подтверждения (%s)",
  async (first) => {
    const { actor, read } = await fixture();
    const ends = Date.now() + 60000;
    const terms = {
      name: "До границы",
      kind: "automatic",
      scope: { type: "all" },
      discount: { type: "percent", value: 3000 },
      confirmed: false,
    };
    await catalogSql(
      "INSERT INTO promo_offers(id,revision,state,kind,ends_at,terms,actor,updated_at) VALUES('boundary',1,'published','automatic',?,?, 'seller',?)",
      ends,
      JSON.stringify(terms),
      Date.now(),
    );
    const before = await (
      await buy("cart", { variantId: "sku-01", quantity: 1, expectedRevision: 2 }, actor.Cookie)
    ).json<Cart>();
    expect(before.totalMinor).toBe(7000);
    vi.useFakeTimers({ now: ends, toFake: ["Date"] });
    try {
      if (first === "edit")
        expect(
          (await buy("cart", { variantId: "sku-01", quantity: 2, expectedRevision: before.revision }, actor.Cookie))
            .status,
        ).toBe(409);
      const current = await read();
      expect(current).toMatchObject({
        totalMinor: 8000,
        favoriteProduct: before.favoriteProduct,
        review: { beforeMinor: 7000, includesDelivery: true },
        lines: [{ quantity: 1 }],
      });
      expect((await buy("quote", {}, actor.Cookie)).status).toBe(409);
      expect((await buy("cart", { confirm: true, expectedRevision: current.revision }, actor.Cookie)).status).toBe(200);
      expect(await getQuote(actor.Cookie)).toMatchObject({ totalMinor: 8000 });
    } finally {
      vi.useRealTimers();
      await catalogSql("DELETE FROM promo_offers WHERE id='boundary'");
    }
  },
);
