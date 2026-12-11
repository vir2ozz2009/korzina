import { z } from "zod";
import { catalogImageContract, catalogSearchContract } from "./catalog";
export const offerPageInput = z.object({ cursor: z.string().max(2048).optional() });
export const offerSignalsContract = z.object({
  sale: z.boolean(),
  bundles: z.boolean(),
  version: z.string(),
  validUntil: z.number().nullable(),
});
export const salePageContract = catalogSearchContract.extend({
  next: z.string().nullable(),
  version: z.string(),
  validUntil: z.number().nullable(),
});
const bundleContract = z.object({
  id: z.string(),
  revision: z.number(),
  name: z.string(),
  currency: z.string(),
  priceMinor: z.number().int(),
  comparisonMinor: z.number().int(),
  limit: z.number().int().nullable(),
  betterAutomatic: z.boolean().default(false),
  components: z.array(
    z.object({
      variantId: z.string(),
      productId: z.string(),
      name: z.string(),
      unit: z.string(),
      quantity: z.number().int(),
      image: catalogImageContract.nullable(),
    }),
  ),
});
export const bundlePageContract = z.object({
  items: z.array(bundleContract),
  next: z.string().nullable(),
  version: z.string(),
  validUntil: z.number().nullable(),
});
export type StorefrontBundle = z.infer<typeof bundleContract>;
