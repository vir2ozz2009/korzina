import { z } from "zod";
import type { OrderStage } from "./buyer-order";
import type { ChangeSide } from "./order-changes";

const position = z.coerce.number().int().positive();
export const chatHistoryInput = z.object({ before: position.optional(), after: position.optional() });
const chatListInput = z.object({
  cursor: z.string().max(600).optional(),
});
export const chatFilterInput = chatListInput.extend({ filter: z.enum(["all", "waiting"]).default("all") });
export const chatReadInput = z.strictObject({ through: z.number().int().positive() });
export const chatSendInput = z.strictObject({
  text: z.string().trim().max(8192).optional(),
  mediaId: z.uuid().optional(),
});
export type ChatSend = z.infer<typeof chatSendInput>;

export type OrderChatEntry = {
  id: number;
  createdAt: number;
  side: ChangeSide | "system";
} & (
  | { kind: "message"; text?: string; mediaId?: string }
  | { kind: "event"; event: string; pending?: boolean; changeId?: string }
);
export type OrderChatHistory = {
  entries: OrderChatEntry[];
  cursor?: number;
  writable: boolean;
  closesAt?: number;
  number?: number;
  stage?: OrderStage;
  image?: import("./catalog").CatalogImage | null;
  name?: string;
  balance?: { amountMinor: number; currency: string; kind: "topUp" | "refund" };
};
export type OrderChatSummary = {
  number: number;
  stage: OrderStage;
  method?: "delivery" | "pickup";
  lastAt: number;
  preview: string;
  unread: number;
  waiting: boolean;
  writable: boolean;
  image: import("./catalog").CatalogImage | null;
  previewKind: "message" | "event";
  previewSide: ChangeSide | "system";
};
export type ApplicationChatSummary = Omit<OrderChatSummary, "number" | "stage" | "method"> & {
  applicationId: string;
  productName: string;
  number?: never;
  stage?: never;
  method?: never;
};
export type OrderChatList = {
  chats: (OrderChatSummary | ApplicationChatSummary)[];
  cursor?: string;
  closedCount?: number;
  unread?: number;
};
