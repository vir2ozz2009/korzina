import { z } from "zod";
import type { CatalogImage } from "./catalog";
import { chatSendInput } from "./order-chat";

const id = z.string().min(1).max(120);
const revision = z.number().int().nonnegative();
export const applicationCreate = chatSendInput.extend({ productId: id, text: z.string().trim().min(1).max(1000) });
export const applicationOffer = z.strictObject({
  expectedRevision: revision,
  amountMinor: z.number().int().positive().max(1_000_000_000_000),
  description: z.string().trim().min(1).max(300),
});
export const applicationClose = z.strictObject({ expectedRevision: revision });
export const restockSelect = z.strictObject({
  variantId: id,
  wave: revision,
  selected: z.boolean(),
  expectedRevision: revision,
});
export const restockQuery = z.object({ ids: z.string().max(16000) });
export type ApplicationOffer = {
  id: string;
  amountMinor: number;
  description: string;
  createdAt: number;
  usedOrder: number | null;
};
export type ApplicationEvent = {
  id: number;
  createdAt: number;
  side: "buyer" | "seller" | "system";
  kind: "message" | "offer" | "closed" | "ordered" | "cancelled";
  text?: string;
  mediaId?: string;
  offer?: ApplicationOffer;
  order?: number;
  nextApplication?: string;
};
export type ApplicationSummary = {
  id: string;
  productId: string;
  name: string;
  image: CatalogImage | null;
  customerName: string | null;
  open: boolean;
  revision: number;
  lastAt: number;
  unread: number;
  waiting: boolean;
  currentOrder: number | null;
  offerId: string | null;
};
export type ApplicationHistory = ApplicationSummary & {
  currentOffer?: ApplicationOffer;
  initialText: string;
  currency: string;
  available: boolean;
  inCart: boolean;
  otherSeen: number;
  entries: ApplicationEvent[];
  cursor?: number;
};
export type RestockState = { variantId: string; wave: number; revision: number; selected: boolean; available: boolean };
