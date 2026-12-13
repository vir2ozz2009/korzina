import type { OrderChatList, OrderChatSummary } from "../../../src/shared/contracts/order-chat";
import { ApiError } from "../../../src/shared/errors";
import type { ChatActor } from "./access";
import { labels } from "./labels";

type Row = Omit<OrderChatSummary, "waiting" | "writable" | "image" | "previewSide" | "previewKind"> & {
  waiting: number;
  writable: number;
  image: string | null;
  sellerWaiting: number;
  closedCount: number;
};
export function orderChatList(
  storage: DurableObjectStorage,
  actor: ChatActor,
  cursor?: string,
  filter: "all" | "waiting" = "all",
  now = Date.now(),
): OrderChatList {
  const buyer = actor.side === "buyer";
  if (buyer && filter !== "all") throw new ApiError("VALIDATION", "Фильтр недоступен");
  const unread = buyer ? "buyer_unread" : "seller_unread";
  const after = cursor?.split(".").map(Number);
  if (after && (after.length !== 4 || after.some((n) => !Number.isSafeInteger(n) || n < 0)))
    throw new ApiError("VALIDATION", "Страница сообщений недоступна");
  const rows = storage.sql
    .exec<Row>(
      `WITH summaries AS (
      SELECT c.order_number AS number,c.stage AS stage,c.method,c.last_at AS lastAt,c.last_preview AS preview,
        (SELECT COUNT(*) FROM order_chat closed WHERE ${buyer ? "closed.customer=? AND" : ""} closed.completed_at<=? ${filter === "waiting" ? "AND closed.waiting=1" : ""}) AS closedCount,
        c.${unread} AS unread,c.waiting AS sellerWaiting,
        (c.completed_at IS NULL OR c.completed_at>?) AS writable,
        ${buyer ? "(COALESCE(c.composition_expires_at>?,0) OR c.time_waiting OR c.debt>0)" : "c.waiting"} AS waiting,
        c.image
      FROM order_chat c ${buyer ? "WHERE c.customer=?" : ""}
    ) SELECT * FROM summaries WHERE ${filter === "waiting" ? "waiting=1" : "1"}
      ${after ? "AND (writable,waiting,lastAt,number)<(?,?,?,?)" : ""}
      ORDER BY writable DESC,waiting DESC,lastAt DESC,number DESC LIMIT 21`,
      ...(buyer ? [actor.id] : []),
      now - 7 * 86_400_000,
      now - 7 * 86_400_000,
      ...(buyer ? [now, actor.id] : []),
      ...(after ?? []),
    )
    .toArray();
  const chats = rows.slice(0, 20).map(
    ({ image, waiting, writable, sellerWaiting, closedCount: _closed, ...row }): OrderChatSummary => ({
      ...row,
      waiting: !!waiting,
      writable: !!writable,
      image: image ? JSON.parse(image) : null,
      preview: row.preview.startsWith("message:") ? row.preview.slice(8) : (labels[row.preview] ?? row.preview),
      previewKind: row.preview.startsWith("message:") ? "message" : "event",
      previewSide: row.preview.startsWith("message:") ? (sellerWaiting ? "buyer" : "seller") : "system",
    }),
  );
  const last = chats.at(-1);
  return {
    chats,
    closedCount: rows[0]?.closedCount ?? 0,
    cursor: last && rows.length > 20 ? `${+last.writable}.${+last.waiting}.${last.lastAt}.${last.number}` : undefined,
  };
}
