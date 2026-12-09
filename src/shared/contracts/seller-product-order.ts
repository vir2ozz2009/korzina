import { z } from "zod";
import type { SellerProductRow } from "./seller-catalog";

const id = z.string().min(1).max(120);
export const sellerProductOrderInput = z.strictObject({
  expectedRevision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  action: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("move"), id, beforeId: id.nullable() }),
    z.strictObject({
      kind: z.literal("first"),
      ids: z
        .array(id)
        .min(1)
        .max(32)
        .refine((ids) => new Set(ids).size === ids.length),
    }),
  ]),
});
export type SellerProductOrderInput = z.infer<typeof sellerProductOrderInput>;
export type SellerProductPage = {
  items: SellerProductRow[];
  revision: number;
  total: number;
  offset: number;
  nextCursor: string | null;
};
export type SellerProductOrderResult = { revision: number; applied: string[] };
