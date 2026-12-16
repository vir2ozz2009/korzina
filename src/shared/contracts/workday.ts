import { z } from "zod";
import { workdayActions, workdayFocuses, workdayStages } from "../workday-kinds";
import type { CatalogImage } from "./catalog";

export { workdayActions, workdayStages };
export const workdayFocus = z.enum(workdayFocuses);
export type WorkdayFocus = z.infer<typeof workdayFocus>;
export const workdayDay = z.object({ day: z.iso.date().optional(), version: z.string().max(250).optional() });
export const workdayMonth = z.object({
  version: workdayDay.shape.version,
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/u)
    .optional(),
});
export const packingQuery = workdayDay.extend({ cursor: z.string().max(500).optional() });
type SellerRefundSummary = {
  count: number;
  totalMinor: number;
  detailsReadyCount: number;
  detailsNeededCount: number;
  cashCount: number;
};
export type SellerWorkday = {
  stockNotes?: {
    id: string;
    productId: string;
    name: string;
    unit: string;
    waitingCount: number;
    image: CatalogImage | null;
  }[];
  rev: number;
  version: string;
  day: string;
  timeZone: string;
  count: number;
  totalMinor?: number;
  currency?: string;
  debtMinor?: number;
  refund?: SellerRefundSummary;
  stages: Record<(typeof workdayStages)[number], number>;
  actions: Partial<Record<(typeof workdayActions)[number], number>>;
  upcoming?: { window: string; count: number };
};
type SellerPackingOrder = { number: number; name: string | null; quantity: number; window?: string };
export type SellerPackingRow = {
  image: CatalogImage | null;
  productId: string;
  variantId: string;
  name: string;
  variant: string;
  quantity: number;
  orders: SellerPackingOrder[];
};
export type SellerPastOrder = {
  number: number;
  name: string | null;
  day: string;
  method: "delivery" | "pickup";
  window: string;
  rows: SellerPackingRow[];
};
export type SellerPackingList = {
  rev: number;
  day: string;
  today: string;
  hasTimes: boolean;
  timeZone: string;
  todayOrderCount: number;
  past?: { count: number; rows: SellerPastOrder[]; cursor?: string };
  windows: { id: string; passed: boolean; count: number; rows: SellerPackingRow[] }[];
};
export type SellerOrderCalendar = {
  rev: number;
  version: string;
  month: string;
  today: string;
  counts: Record<string, number>;
};
