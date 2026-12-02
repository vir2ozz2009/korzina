import { cartTotals } from "../../../src/shared/cart-totals";
import type { Cart } from "../../../src/shared/contracts/cart";
import { formatMinor } from "../../../src/shared/money";
import { type Candidate, calculatePromo, promoLabel } from "../promo/calculate";
import { promoContext } from "../promo/cart";
import type { DeliveryContext } from "../promo/delivery-calculation";
import { bundleComponents } from "../promo/group-catalog";
export function priceExample(
  storage: DurableObjectStorage,
  cart: Cart,
  currency: string,
  now: number,
  options: {
    promotions: boolean;
    code?: string;
    personalRateBps?: number;
    without: boolean;
    delivery: DeliveryContext;
    minimum: number;
  },
) {
  const { without, code, promotions, personalRateBps } = options;
  const context = promotions
    ? promoContext(
        storage,
        "favorite-example",
        true,
        { code: code ?? null, alternative: null },
        now,
        false,
        null,
        false,
      )
    : null;
  // The sample offer is provided by the editor and exists only in this calculation.
  const personal: Candidate | undefined =
    promotions && personalRateBps
      ? {
          id: "favorite-example:personal",
          revision: 0,
          used: 0,
          personalUsed: 0,
          status: "active",
          personal: { goal: "permanent", issuedAt: now, expiresAt: null },
          terms: {
            name: "Моё личное предложение",
            kind: "automatic",
            confirmed: true,
            discount: { type: "percent", value: personalRateBps },
            scope: { type: "all" },
          },
        }
      : undefined;
  const candidates = [...(context?.candidates ?? []), ...(personal ? [personal] : [])].filter(
    (c) => !without || c.terms.delivery,
  );
  const input = without
    ? {
        ...cart,
        ...cartTotals(
          cart.lines.map(({ oldPriceMinor, ...line }) => ({ ...line, priceMinor: oldPriceMinor ?? line.priceMinor })),
        ),
        favoriteProduct: undefined,
      }
    : cart;
  const priced = calculatePromo(
    input,
    candidates,
    context?.buyer ?? { confirmed: true, completed: 0, exactUsed: false },
    (t) => promoLabel(t, (v) => formatMinor(v, currency)),
    code,
    bundleComponents(storage, candidates, now),
    options.delivery,
    personal?.id,
    options.minimum,
  );
  priced.favoriteProduct = cart.favoriteProduct;
  return priced;
}
