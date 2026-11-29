import { z } from "zod";

const revision = z.string().min(1);
const count = z.number().int().nonnegative();
const timestamp = z.iso.datetime();

export const customerRef = z.strictObject({
  id: z.string().min(1),
  displayName: z.string(),
  phone: z.string().nullable(),
  confirmed: z.boolean(),
  telegramUsername: z.string().nullable().optional(),
  lastOrderAt: timestamp,
  revision,
});

export const customerSummary = z.strictObject({
  revision,
  totalOrders: count,
  inProgress: count,
  completed: count,
  lastCompletedAt: timestamp.nullable(),
  historyComplete: z.boolean(),
  money: z
    .strictObject({
      purchasesMinor: count,
      averageMinor: count.nullable(),
      currency: z.string().min(1),
    })
    .optional(),
});

export type CustomerRef = z.infer<typeof customerRef>;
export type CustomerSummary = z.infer<typeof customerSummary>;
