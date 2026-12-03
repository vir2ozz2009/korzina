import { z } from "zod";

const amount = z.number().int().min(1).max(1_000_000_000);
export const referralTerms = z.strictObject({ discountMinor: amount, rewardMinor: amount });
export const referralCommand = z
  .strictObject({
    action: z.enum(["save", "pause", "resume"]),
    expectedVersion: z.number().int().nonnegative(),
    terms: referralTerms.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.action === "save" && !value.terms)
      ctx.addIssue({ code: "custom", path: ["terms"], message: "Укажите обе суммы" });
  });
export const referralAccept = z.strictObject({ token: z.uuid(), expectedVersion: z.number().int().positive() });
export type ReferralProgram = {
  version: number;
  active: boolean;
  terms: z.infer<typeof referralTerms> | null;
};
export type ReferralStatus = "Ждём заказ" | "Друг оформил заказ" | "Награда получена";
