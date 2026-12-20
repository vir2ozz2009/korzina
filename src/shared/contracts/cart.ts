import { z } from "zod";
import { cashbackQuote, cashbackSelection } from "./cashback";
import { catalogImageContract } from "./catalog";
import { deliveryBenefitContract, promoCode, promoReasons, promoTerms } from "./promo";

const expectedRevision = z.number().int().nonnegative();
const cartChangeInput = z.object({
  variantId: z.string().min(1).max(120),
  quantity: z.number().int().min(0).max(999),
  expectedRevision,
  topup: z.string().min(1).max(160).optional(),
});
export const cartCommandInput = z.union([
  z.object({ cashback: cashbackSelection, expectedRevision, confirmCashback: z.boolean().optional() }),
  z.object({ cashbackCompare: z.literal(true), expectedRevision }),
  z.object({ personalOfferId: z.string().min(1).max(120).nullable(), expectedRevision }),
  cartChangeInput,
  z.object({
    addItems: z
      .array(z.object({ variantId: z.string().min(1).max(120), quantity: z.number().int().min(1).max(999) }))
      .min(1)
      .max(50)
      .refine((items) => new Set(items.map(({ variantId }) => variantId)).size === items.length),
    expectedRevision,
  }),
  z.object({ confirm: z.literal(true), expectedRevision }),
  z.object({ promoAction: z.enum(["remove", "keep"]), expectedRevision }),
  z.object({
    promoAction: z.literal("compare"),
    code: promoCode,
    publicOfferId: z.string().max(120).optional(),
    expectedRevision,
  }),
  z.object({
    promoAction: z.literal("apply"),
    code: promoCode,
    publicOfferId: z.string().max(120).optional(),
    comparedTotal: z.number().int().nonnegative().optional(),
    comparedDeliveryMinor: z.number().int().nonnegative().nullable().optional(),
    expectedRevision,
  }),
]);
export type CartCommandInput = z.infer<typeof cartCommandInput>;
const money = z.number().int();
export const offerLine = z.object({
  applicationId: z.string(),
  offerId: z.string(),
  description: z.string(),
  state: z.enum(["active", "changed", "closed", "unavailable"]).optional(),
  currentAmountMinor: z.number().int().nullable().optional(),
  currentDescription: z.string().nullable().optional(),
});
const cartLine = z.object({
  offer: offerLine.optional(),
  variantId: z.string(),
  productId: z.string(),
  name: z.string(),
  unit: z.string(),
  quantity: z.number().int().positive(),
  priceMinor: money,
  catalogPriceMinor: money.optional(),
  oldPriceMinor: money.nullable().optional(),
  categoryId: z.string().nullable().optional(),
  nextPriceAt: z.number().nullable().optional(),
  stock: z.number().int().nullable(),
  available: z.boolean(),
  image: catalogImageContract.nullable(),
  totalMinor: money.optional(),
});
const cartAdjustment = z.object({
  kind: z.string(),
  sourceId: z.string(),
  label: z.string(),
  amount: money,
  source: z.enum(["regular", "referral"]).optional(),
  sourceRevision: z.number().optional(),
  rateBps: money.optional(),
  productId: z.string().optional(),
  choiceRevision: expectedRevision.optional(),
  code: z.string().optional(),
  minimumMinor: money.optional(),
  purchase: z.object({ mode: z.enum(["exact", "from"]), number: z.number() }).optional(),
  groups: z
    .object({
      type: z.enum(["gift", "bundle"]),
      bundle: z
        .object({
          priceMinor: money,
          totalMinor: money,
          components: z.array(
            z.object({
              variantId: z.string(),
              name: z.string(),
              unit: z.string(),
              quantity: z.number().int().positive(),
            }),
          ),
        })
        .optional(),
      count: z.number().int().positive(),
      possible: z.number().int().positive(),
      limit: z.number().int().positive().optional(),
    })
    .optional(),
  allocations: z
    .array(
      z.object({
        variantId: z.string(),
        amount: money,
        baseMinor: money.optional(),
        units: z.array(z.object({ quantity: z.number().int().positive(), paidMinor: money })).optional(),
        gifts: z.number().int().positive().optional(),
      }),
    )
    .optional(),
});
export const cartCodePage = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        terms: promoTerms,
        applicableNow: z.boolean(),
        missingMinor: money,
        savingsMinor: money.nullable(),
      }),
    )
    .max(50),
  applicableCount: z.number().int().nonnegative(),
  nextCursor: z.string().optional(),
});
const promoResult = z.object({
  codes: cartCodePage.optional(),
  personalSelectionUnavailable: z.boolean().optional(),
  selectedPersonalId: z.string().nullable().optional(),
  offerType: z.enum(["discount", "gift", "bundle", "delivery"]).optional(),
  code: z.string().optional(),
  reason: z.enum(promoReasons).optional(),
  missingMinor: money.optional(),
  missingQuantity: z.number().optional(),
  hint: z
    .object({
      missingMinor: money,
      label: z.string(),
      type: z.enum(["discount", "delivery", "code"]).optional(),
      savingsMinor: money.nullable().optional(),
      publicOfferId: z.string().optional(),
    })
    .optional(),
  groupHints: z
    .array(
      z.object({
        id: z.string(),
        type: z.enum(["gift", "bundle"]),
        name: z.string(),
        missing: z.array(
          z.object({
            variantId: z.string(),
            quantity: z.number().int().positive(),
            name: z.string(),
            unit: z.string(),
          }),
        ),
        unavailable: z.boolean().optional(),
        giftQuantity: z.number().int().positive().optional(),
        remainingSets: z.number().int().positive().optional(),
        priceMinor: money.optional(),
        savingsMinor: money.optional(),
        code: z.string().optional(),
      }),
    )
    .optional(),
  telegramHint: z.boolean().optional(),
  alternative: z
    .object({
      code: z.string(),
      totalMinor: money,
      deliveryMinor: money.nullable().optional(),
      reason: z.enum(promoReasons).optional(),
      missingMinor: money.optional(),
      missingQuantity: z.number().optional(),
    })
    .optional(),
  nextChangeAt: z.number().optional(),
});
const cartIssue = z.object({
  variantId: z.string(),
  oldPriceMinor: money.optional(),
  remaining: z.number().int().nonnegative().optional(),
  unavailable: z.boolean().optional(),
  offerChanged: z.boolean().optional(),
  applicationId: z.string().optional(),
});
const cartReview = z.object({
  beforeMinor: money,
  includesDelivery: z.literal(true).optional(),
  changes: z.array(cartIssue),
});
const baseCartContract = z.object({
  favoriteProduct: z
    .object({
      activeProductId: z.string().nullable(),
      currentProductId: z.string().nullable(),
      futureProductId: z.string().nullable(),
      rateBps: money,
      programRevision: expectedRevision,
      choiceRevision: expectedRevision,
      nextChangeAt: money.nullable(),
    })
    .optional(),
  cashback: cashbackQuote.optional(),
  cashbackUnavailable: z.boolean().optional(),
  revision: expectedRevision,
  currency: z.string().nullable(),
  lines: z.array(cartLine),
  count: z.number().int().nonnegative(),
  totalMinor: money,
  adjustments: z.array(cartAdjustment),
  itemsMinor: money.optional(),
  delivery: z
    .object({
      freeFromMinor: money.optional(),
      baseMinor: money.nullable(),
      feeMinor: money.nullable(),
      missingMinor: money.optional(),
      benefit: deliveryBenefitContract.optional(),
    })
    .optional(),
  promo: promoResult.optional(),
  review: cartReview.optional(),
});
export const cartContract = baseCartContract.extend({
  cashbackAlternative: z
    .object({
      cart: baseCartContract,
      removedDiscounts: z.array(z.string()),
      beforeMinor: money,
      afterMinor: money,
      deliveryUnknown: z.boolean().optional(),
    })
    .optional(),
});
export type CartLine = z.infer<typeof cartLine>;
export type CartAdjustment = z.infer<typeof cartAdjustment>;
export type CartIssue = z.infer<typeof cartIssue>;
export type CartReview = z.infer<typeof cartReview>;
export type Cart = z.infer<typeof cartContract>;
