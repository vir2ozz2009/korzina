import { z } from "zod";

export const regularPeriod = z.union([z.literal(7), z.literal(14), z.literal(30)]);
export const regularProgramInput = z.strictObject({
  expectedVersion: z.int().nonnegative(),
  active: z.boolean(),
  rateBps: z.int().min(0).max(10_000),
});
export const regularPeriodInput = z.strictObject({ period: regularPeriod, expectedVersion: z.int().nonnegative() });
export const regularCartInput = z.strictObject({
  period: regularPeriod.nullable(),
  expectedRevision: z.int().nonnegative(),
  expectedVersion: z.int().nonnegative(),
  programVersion: z.int().nonnegative(),
});
export type RegularProgram = { version: number; active: boolean; rateBps: number };
export type RegularSelection = { period: 7 | 14 | 30; expectedVersion: number; programVersion: number };
export type RegularState = {
  program: RegularProgram;
  telegram: boolean;
  promotions: boolean;
  enabled: boolean;
  period: 7 | 14 | 30;
  version: number;
  selection: RegularSelection | null;
  cartRevision: number;
  offer: { rateBps: number; throughDate: string } | null;
};
export type RegularForecast = {
  productId: string;
  variantId: string;
  name: string;
  unit: string;
  quantity: number;
  buyers: number;
};
