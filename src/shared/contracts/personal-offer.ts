import { z } from "zod";

const identifier = z.string().min(1).max(120);
const amount = z.number().int().min(1).max(1_000_000_000);
const scope = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("all") }),
  z.strictObject({
    type: z.enum(["products", "variants", "categories"]),
    ids: z
      .array(identifier)
      .min(1)
      .max(50)
      .refine((ids) => new Set(ids).size === ids.length),
  }),
]);
export const personalOfferInput = z
  .strictObject({
    recipientId: identifier,
    notifyTelegram: z.boolean().optional(),
    replaceId: identifier.optional(),
    expectedRevision: z.number().int().nonnegative().optional(),
    goal: z.enum(["next", "permanent"]),
    kind: z.enum(["automatic", "code"]),
    discount: z.discriminatedUnion("type", [
      z.strictObject({
        type: z.literal("percent"),
        value: z.number().int().min(1).max(10_000),
        capMinor: amount.optional(),
      }),
      z.strictObject({ type: z.literal("fixed"), value: amount }),
    ]),
    scope,
    minimumMinor: z.number().int().min(0).max(1_000_000_000),
    throughDate: z.iso.date().nullable(),
  })
  .refine((input) => input.goal !== "permanent" || (input.kind === "automatic" && input.discount.type === "percent"))
  .refine(
    (input) =>
      (input.replaceId === undefined && input.expectedRevision === undefined) ||
      (input.goal === "permanent" && input.replaceId !== undefined && input.expectedRevision !== undefined),
  );
export type PersonalOfferInput = z.infer<typeof personalOfferInput>;
