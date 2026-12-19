import type { z } from "zod";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { TopupGoal, TopupTile, topupReadInput } from "../../../src/shared/contracts/cart-topup";
import { ApiError } from "../../../src/shared/errors";
import { assess, type Candidate } from "../../../src/shared/promo/calculate";
import type { TopupPricing } from "../../../src/shared/promo/hint-source";
import { scopedPositionSubtotal } from "../../../src/shared/promo/order-minimum";
import type { ShopEnv } from "../../shop/env";
import { groupTopupVariants, rankTopup, topupTiles, topupVariants } from "../catalog/topup";
import { purchaseSummary } from "./summary";
import { topupBase, topupOffer, topupOfferKey } from "./topup-goal";

type Input = z.infer<typeof topupReadInput>;
type Result = {
  revision: number;
  currency: string | null;
  goal: TopupGoal | null;
  products: TopupTile[];
  next: string | null;
  title?: string;
};

export function readTopup(env: ShopEnv["Bindings"], subject: string, input: Input): Result {
  let result: Result = { revision: 0, currency: null, goal: null, products: [], next: null };
  if (!subject) return result;
  purchaseSummary(env, subject, (cart, pricing, goal) => {
    result = present(env, cart, pricing, goal, input);
  });
  return result;
}

function present(
  env: ShopEnv["Bindings"],
  cart: Cart,
  pricing: TopupPricing | undefined,
  goal: TopupGoal | null,
  input: Input,
): Result {
  const result = { revision: cart.revision, currency: cart.currency, goal, products: [], next: null };
  const browse = !!input.offer;
  const offer = pricing?.candidates.find((item) =>
    input.offer ? topupOfferKey(item) === input.offer : goal?.id === `${goal?.kind}:${topupOfferKey(item)}`,
  );
  if (browse && !canBrowse(env, cart, offer, pricing)) throw new ApiError("NOT_FOUND", "Предложение недоступно");
  if (!browse && (!goal || (input.goal && input.goal !== goal.id))) return { ...result, goal: null };
  const now = Date.now();
  const rows = topupVariants(env.storage, cart, now, env.features.promotions, {
    offer,
    product: input.product,
    after: input.after,
    browse,
  });
  const groups =
    browse || !goal
      ? groupTopupVariants(rows)
      : rankTopup(
          rows,
          cart,
          goal,
          (value) => topupBase(value, goal.kind, offer),
          pricing,
          input.order?.split(",") ?? [],
        );
  const threshold = input.product ? 50 : 20;
  const variants = input.product ? (groups[0]?.slice(0, threshold) ?? []) : [];
  const next = input.product
    ? rows.length > threshold
      ? rows[threshold - 1].id
      : null
    : groups.length > threshold
      ? groups[threshold - 1][0].productId
      : null;
  const products = topupTiles(
    env,
    input.product ? (variants.length ? [variants] : []) : groups.slice(0, threshold),
    input.product ? 50 : browse ? 2 : 1,
  );
  const validUntil = rows.reduce(
    (until, row) => Math.min(until, row.nextPriceAt ?? Infinity),
    goal?.validUntil ?? Infinity,
  );
  return {
    ...result,
    goal: goal && {
      ...goal,
      validUntil: Number.isFinite(validUntil) ? validUntil : null,
      scopeName: scopeLabel(env, offer),
    },
    products: products.map((item, index) => (input.product ? item : { ...item, variantCount: groups[index].length })),
    next,
    ...(browse && { title: scopeLabel(env, offer) ?? offer?.terms.name }),
  };
}

function scopeLabel(env: ShopEnv["Bindings"], offer?: Candidate) {
  const scope = offer?.terms.scope;
  if (!scope || scope.type === "all") return;
  if (scope.type === "categories" && scope.ids.length === 1) {
    return env.storage.sql
      .exec<{ name: string }>("SELECT name FROM categories WHERE id=? AND visible=1", scope.ids[0])
      .toArray()[0]?.name;
  }
  return offer?.terms.name;
}

export function checkTopupAdd(
  env: ShopEnv["Bindings"],
  subject: string,
  id: string,
  variant: string,
  revision: number,
) {
  let allowed = false;
  purchaseSummary(
    env,
    subject,
    (cart, pricing, goal) => {
      if (!goal || goal.id !== id || cart.revision !== revision) return;
      const offer = pricing?.candidates.find((item) => id === `${goal.kind}:${topupOfferKey(item)}`);
      const rows = topupVariants(env.storage, cart, Date.now(), env.features.promotions, { offer, variant });
      allowed = rankTopup(rows, cart, goal, (value) => topupBase(value, goal.kind, offer), pricing, []).length > 0;
    },
    true,
  );
  return allowed;
}

function canBrowse(env: ShopEnv["Bindings"], cart: Cart, offer?: Candidate, pricing?: TopupPricing) {
  if (!env.features.promotions || !offer || !pricing || offer.terms.delivery || !topupOffer(offer, pricing.code))
    return false;
  const result = assess(
    offer,
    cart.lines.filter((line) => line.available),
    pricing.buyer,
    undefined,
    scopedPositionSubtotal(offer.terms, cart),
  );
  return result.reason === "minimum" || result.reason === undefined;
}
