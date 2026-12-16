import { z } from "zod";
import type { PaymentState } from "./buyer-order";
import type { Cart, CartAdjustment, CartLine } from "./cart";
import type { CashbackSnapshot } from "./cashback";
import type { CompositionFloor } from "./order-changes";
import type { DeliveryBenefit } from "./promo";
import type { Receiving, ReceivingAvailability } from "./receiving";
import type { TimeChoice } from "./receiving-time";
import type { RegularSelection } from "./regular-orders";
import { type PaymentOption, paymentOptionId, paymentOptionInput } from "./seller-payments";

const methodInput = z.enum(["cash", "transfer"]);
export const paymentSettingsInput = z.object({
  minimumMinor: z.number().int().nonnegative(),
  methods: z.array(methodInput).max(2),
  instruction: z.string().trim().max(2000).optional(),
  qrSrc: z.union([z.url({ protocol: /^https$/u }), z.string().regex(/^\/demo\/[a-z0-9-]+\.png$/u)]).optional(),
  options: z.array(paymentOptionInput).max(20).optional(),
});
export const shopContactsInput = z
  .array(
    z.object({
      title: z.string().trim().min(1).max(80),
      href: z
        .string()
        .url()
        .refine((value) => ["https:", "tel:", "mailto:"].includes(new URL(value).protocol)),
    }),
  )
  .max(8);
export const checkoutInput = z.discriminatedUnion("payment", [
  z.strictObject({ quoteRevision: z.uuid(), payment: z.literal("cash") }),
  z.strictObject({
    quoteRevision: z.uuid(),
    payment: z.literal("transfer"),
    proofMediaId: z.uuid().optional(),
    methodId: paymentOptionId.optional(),
  }),
]);
export const receiptQuoteInput = z.strictObject({ quoteRevision: z.uuid(), proofMediaId: z.uuid() });
export type CheckoutCommand = z.infer<typeof checkoutInput>;
export type PaymentSettings = z.infer<typeof paymentSettingsInput>;
type PurchaseLine = Pick<CartLine, "variantId" | "productId" | "name" | "unit" | "quantity" | "priceMinor"> & {
  offer?: CartLine["offer"];
  lineId?: string;
  totalMinor: number;
  promoSavingsMinor?: number;
  undiscountedQuantity?: number;
  oldPriceMinor?: CartLine["oldPriceMinor"];
  image: CartLine["image"];
};
export type PurchaseQuote = {
  regular?: boolean;
  regularSelection?: RegularSelection;
  favoriteProduct?: Cart["favoriteProduct"];
  cashback?: CashbackSnapshot;
  revision: number;
  minimumMinor?: number;
  compositionConditions?: CompositionFloor[];
  currency: string;
  lines: PurchaseLine[];
  adjustments?: CartAdjustment[];
  itemsMinor: number;
  itemsBeforeDiscountMinor?: number;
  deliveryMinor: number;
  deliveryBenefit?: DeliveryBenefit;
  totalMinor: number;
  receiving: Receiving;
  fulfillment: Extract<ReceivingAvailability, { available: true }>;
  time: TimeChoice | null;
  phone: string | null;
  telegramLinked: boolean;
  paymentSettings: PaymentSettings;
};

export type QuoteResponse = PurchaseQuote & { quoteRevision: string; expiresAt: number };
export type OrderSnapshot = Omit<PurchaseQuote, "paymentSettings"> & {
  payment: CheckoutCommand["payment"];
  paymentStatus: "unpaid" | "pending_review";
  customerName?: string;
  transferReview?: { priorTotalMinor: number; differenceMinor: number; credentialsChanged: boolean };
  paymentOption?: PaymentOption;
};
export type OrderResult = OrderSnapshot & { number: number; receiptAttached?: boolean; paymentState?: PaymentState };
