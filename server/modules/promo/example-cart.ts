import type { z } from "zod";
import { cartTotals } from "../../../src/shared/cart-totals";
import type { promoExampleInput } from "../../../src/shared/contracts/promo";
import { defaultShopTimeZone } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import { addMinor, formatMinor } from "../../../src/shared/money";
import type { ShopEnv } from "../../shop/env";
import { toLine } from "../cart/quote";
import { checkFulfillment, publicFulfillment, readFulfillment } from "../fulfillment/service";
import { assess, type Buyer, type Candidate, calculatePromo, promoLabel } from "./calculate";
import { effectivePrice } from "./cart";
import { deliveryContextFor } from "./delivery-calculation";
import { exampleReceiving, selectExample } from "./example-selection";
import { bundleComponents } from "./group-catalog";
import { datesFor, validateTerms } from "./offers";
import { assessPublicCandidates, describePublicPromos } from "./public-cart";

export function exampleCart(
  env: ShopEnv["Bindings"],
  input: z.infer<typeof promoExampleInput>,
  now = Date.now(),
  personal?: {
    candidates: Candidate[];
    buyer: Buyer;
    goal: "next" | "permanent";
    replaceId?: string;
    draftOnly?: boolean;
  },
) {
  const { terms, enteredCode } = input;
  const settings = readFulfillment(env.storage, env.features.maps);
  const selected = input.automatic ? selectExample(env.storage, terms, now) : { lines: input.lines, problem: null };
  const lines = selected.lines;
  const completed = input.automatic ? Math.max(0, (terms.purchase?.number ?? 1) - 1) : input.completed;
  const confirmed = input.automatic ? true : input.confirmed;
  const receiving =
    input.receiving === "pickup" || (!input.receiving && !terms.delivery && settings.pickup)
      ? { mode: "pickup" as const }
      : exampleReceiving(settings);
  const availability = receiving ? checkFulfillment(settings, receiving) : null;
  const fulfillment = publicFulfillment(settings, env.timeZone ?? defaultShopTimeZone, now);
  const deliveryContext = deliveryContextFor(availability, !!fulfillment.unavailable.delivery);
  validateTerms(env.storage, terms, true, true);
  const { start, end } = datesFor(terms, env.timeZone);
  const { currency } = env.storage.sql
    .exec<{ currency: string }>("SELECT currency FROM catalog_state WHERE id=1")
    .one();
  const cart = readExampleCart(env, lines, currency, now, true);
  // The isolated seller example illustrates the draft on current prices, even for sale items.
  const examplePriceCart = personal?.draftOnly
    ? { ...cart, lines: cart.lines.map((line) => ({ ...line, oldPriceMinor: null })) }
    : cart;
  const status = end !== null && end <= now ? "ended" : start !== null && start > now ? "scheduled" : "active";
  const candidate: Candidate = { id: "example", revision: 0, terms, used: 0, personalUsed: 0, status };
  if (personal) candidate.personal = { goal: personal.goal, issuedAt: now, expiresAt: end };
  const buyer = personal?.buyer ?? { confirmed, completed, exactUsed: false };
  const assessment = personal?.draftOnly
    ? assess(
        candidate,
        examplePriceCart.lines.filter((line) => line.available && line.quantity > 0),
        buyer,
      )
    : undefined;
  const publicOffers = terms.publicInCart ? assessPublicCandidates([candidate], cart, buyer) : [];
  if (
    input.publicOfferId &&
    !publicOffers.some(
      ({ offer, result }) => offer.id === input.publicOfferId && offer.terms.code === enteredCode && !result.reason,
    )
  ) {
    throw new ApiError("VALIDATION", "Акция больше недоступна. Проверьте условия.");
  }
  const priced = calculatePromo(
    examplePriceCart,
    [...(personal?.candidates.filter((item) => item.id !== personal.replaceId) ?? []), candidate],
    buyer,
    (value) => promoLabel(value, (amount) => formatMinor(amount, currency)),
    enteredCode ?? undefined,
    bundleComponents(env.storage, [candidate], now),
    deliveryContext,
  );
  const method = receiving?.mode ?? null;
  const deliveryMinor =
    method === "pickup"
      ? 0
      : (priced.delivery?.feeMinor ??
        (availability?.mode === "delivery" && availability.available && availability.payee === "shop"
          ? availability.feeMinor
          : null));
  const problem =
    selected.problem ??
    (terms.delivery && !settings.delivery
      ? "Доставка не настроена. Откройте настройки получения."
      : terms.delivery && fulfillment.unavailable.delivery
        ? "Доставка сейчас недоступна. Проверьте настройки получения."
        : null);
  return {
    ...priced,
    ...(personal && {
      before: calculatePromo(
        cart,
        personal.candidates,
        buyer,
        (value) => promoLabel(value, (amount) => formatMinor(amount, currency)),
        enteredCode ?? undefined,
        bundleComponents(env.storage, personal.candidates, now),
        deliveryContext,
      ),
    }),
    exampleProblem: problem,
    ...(assessment && "reason" in assessment ? { draftProblem: assessment } : {}),
    receiving,
    availability,
    confirmed,
    completed,
    publicOffers: describePublicPromos(env.storage, publicOffers),
    timeZone: env.timeZone ?? defaultShopTimeZone,
    fulfillment,
    method,
    deliveryMinor,
    payableMinor: addMinor(priced.totalMinor, deliveryMinor ?? 0),
  };
}

export function readExampleCart(
  env: ShopEnv["Bindings"],
  lines: { variantId: string; quantity: number }[],
  currency: string,
  now: number,
  promotions: boolean,
) {
  const effective = effectivePrice("v.", promotions, now);
  const rows = env.storage.sql
    .exec<Omit<Parameters<typeof toLine>[0], "photo" | "image" | "offer"> & { photo: string | null }>(
      `SELECT j.key, v.id AS variantId,p.id AS productId,p.category_id AS categoryId,p.name,v.name AS unit,
      ${effective.price} AS priceMinor,${effective.old} AS oldPriceMinor,v.stock,
      MIN(CAST(json_extract(j.value,'$.quantity') AS INTEGER),COALESCE(NULLIF(v.stock,0),999)) AS quantity,
      (v.visible AND v.product_available AND NOT v.product_paused AND v.sale_pause IS NULL AND
       (v.stock IS NULL OR v.stock>0)) AS available,
      CASE WHEN m.id IS NOT NULL THEN json_object('id',m.id,'edgeColor',m.edge_color,'cropPosition',json(m.crop_position)) END AS photo
      FROM json_each(?) j JOIN variants v ON v.id=json_extract(j.value,'$.variantId')
      JOIN products p ON p.id=v.product_id
      LEFT JOIN media m ON m.id=COALESCE(v.photo_id, (
        SELECT pp.media_id FROM product_photos pp WHERE pp.product_id=p.id ORDER BY pp.position LIMIT 1
      )) AND m.ready=1 AND m.status='attached' GROUP BY v.id ORDER BY j.key`,
      JSON.stringify(lines),
    )
    .toArray();
  const source = { id: env.shop.id, mediaOrigin: env.media.MEDIA_PUBLIC_URL };
  return {
    revision: 0,
    currency,
    ...cartTotals(rows.map((row) => toLine({ ...row, photo: row.photo ? JSON.parse(row.photo) : null }, source))),
  };
}
