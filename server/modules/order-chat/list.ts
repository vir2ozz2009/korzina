import type { OrderChatList, OrderChatSummary } from "../../../src/shared/contracts/order-chat";
import { ApiError } from "../../../src/shared/errors";
import { currentPhotosSql, currentProductPhotos, type PhotoSource } from "../catalog/current-photos";
import type { ChatActor } from "./access";
import { labels } from "./labels";

// Grouping does not reopen the application or make its consumed offer purchasable.
const applicationActive = (alias: string) =>
  `(${alias}.open=1 OR EXISTS(SELECT 1 FROM orders linked WHERE linked.number=${alias}.current_order AND linked.status NOT IN ('completed','cancelled')))`;

type Row = Omit<OrderChatSummary, "waiting" | "writable" | "image" | "previewSide" | "previewKind"> & {
  waiting: number;
  writable: number;
  image: string | null;
  sellerWaiting: number;
  closedCount: number;
  applicationId: string | null;
  productName: string | null;
  sortKey: string;
  productId: string | null;
  variantId: string | null;
  currentPhotos: string | null;
};
export function orderChatList(
  storage: DurableObjectStorage,
  actor: ChatActor,
  cursor?: string,
  filter: "all" | "waiting" = "all",
  now = Date.now(),
  photos?: PhotoSource,
): OrderChatList {
  const buyer = actor.side === "buyer";
  if (buyer && filter !== "all") throw new ApiError("VALIDATION", "Фильтр недоступен");
  const unread = buyer ? "buyer_unread" : "seller_unread";
  let after: [number, number, number, string] | undefined;
  if (cursor) {
    try {
      if (cursor.startsWith("v2:")) after = JSON.parse(atob(cursor.slice(3)));
      else {
        const legacy = cursor.split(".").map(Number);
        after = [legacy[0], legacy[1], legacy[2], `o:${String(legacy[3]).padStart(15, "0")}`];
      }
      if (
        !after ||
        after.length !== 4 ||
        after.slice(0, 3).some((n) => typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) ||
        typeof after[3] !== "string"
      )
        throw new Error();
    } catch {
      throw new ApiError("VALIDATION", "Страница сообщений недоступна");
    }
  }
  const rows = storage.sql
    .exec<Row>(
      `WITH summaries AS (
      SELECT NULL AS applicationId,NULL AS productName,printf('o:%015d',c.order_number) AS sortKey,c.order_number AS number,c.stage AS stage,c.method,c.last_at AS lastAt,c.last_preview AS preview,
        ((SELECT COUNT(*) FROM applications closed WHERE NOT ${applicationActive("closed")} AND ${buyer ? "closed.customer=? AND" : ""} ${filter === "waiting" ? "closed.last_side<>? AND" : ""} 1)+(SELECT COUNT(*) FROM order_chat closed WHERE ${buyer ? "closed.customer=? AND" : ""} closed.completed_at<=? ${filter === "waiting" ? "AND closed.waiting=1" : ""})) AS closedCount,
        c.${unread} AS unread,c.waiting AS sellerWaiting,
        (c.completed_at IS NULL OR c.completed_at>?) AS writable,
        ${buyer ? "(COALESCE(c.composition_expires_at>?,0) OR c.time_waiting OR c.debt>0)" : "c.waiting"} AS waiting,
        c.image,
        ${photos ? "json_extract(o.snapshot,'$.lines[0].productId')" : "NULL"} AS productId,
        ${photos ? "json_extract(o.snapshot,'$.lines[0].variantId')" : "NULL"} AS variantId
      FROM order_chat c ${photos ? "JOIN orders o ON o.number=c.order_number" : ""} ${buyer ? "WHERE c.customer=?" : ""}
      UNION ALL
      SELECT a.id AS applicationId,a.name AS productName,'a:'||a.id AS sortKey,NULL AS number,NULL AS stage,NULL AS method,a.last_at AS lastAt,
       a.preview AS preview,
       ((SELECT count(*) FROM applications closed WHERE NOT ${applicationActive("closed")} ${buyer ? "AND closed.customer=?" : ""} ${filter === "waiting" ? "AND closed.last_side<>?" : ""})+(SELECT count(*) FROM order_chat closed WHERE ${buyer ? "closed.customer=? AND" : ""} closed.completed_at<=? ${filter === "waiting" ? "AND closed.waiting=1" : ""})) AS closedCount,
       a.${unread} AS unread,(a.last_side='buyer') AS sellerWaiting,${applicationActive("a")} AS writable,(a.last_side='${buyer ? "seller" : "buyer"}') AS waiting,a.image,a.product_id AS productId,NULL AS variantId
      FROM applications a ${buyer ? "WHERE a.customer=?" : ""}
    ) SELECT *,${photos ? currentPhotosSql("json_array(json_object('productId',summaries.productId,'variantId',summaries.variantId))") : "NULL"} AS currentPhotos FROM summaries WHERE ${filter === "waiting" ? "waiting=1" : "1"}
      ${after ? "AND (writable,waiting,lastAt,sortKey)<(?,?,?,?)" : ""}
      ORDER BY writable DESC,waiting DESC,lastAt DESC,sortKey DESC LIMIT 21`,
      ...(buyer ? [actor.id] : []),
      ...(filter === "waiting" ? [actor.side] : []),
      ...(buyer ? [actor.id] : []),
      now - 7 * 86_400_000,
      now - 7 * 86_400_000,
      ...(buyer ? [now, actor.id] : []),
      ...(buyer ? [actor.id] : []),
      ...(filter === "waiting" ? [actor.side] : []),
      ...(buyer ? [actor.id] : []),
      now - 7 * 86_400_000,
      ...(buyer ? [actor.id] : []),
      ...(after ?? []),
    )
    .toArray();
  const photoRows = photos
    ? currentProductPhotos(
        photos,
        rows
          .filter((row) => !!row.productId)
          .map((row) => ({
            productId: row.productId as string,
            variantId: row.variantId ?? undefined,
            image: row.image ? JSON.parse(row.image) : null,
          })),
        JSON.stringify(rows.flatMap((row) => JSON.parse(row.currentPhotos ?? "[]"))),
      )
    : [];
  const photoMap = new Map(photoRows.map((row) => [JSON.stringify([row.productId, row.variantId]), row.image]));
  const chats = rows
    .slice(0, 20)
    .map(
      ({
        image,
        productId,
        variantId,
        currentPhotos: _photos,
        waiting,
        writable,
        sellerWaiting,
        closedCount: _closed,
        applicationId,
        productName,
        sortKey: _sort,
        ...row
      }): OrderChatList["chats"][number] => ({
        ...row,
        ...(applicationId
          ? {
              number: undefined,
              stage: undefined,
              method: undefined,
              applicationId,
              productName: productName ?? "Товар",
            }
          : {}),
        waiting: !!waiting,
        writable: !!writable,
        image: photoMap.has(JSON.stringify([productId, variantId ?? undefined]))
          ? (photoMap.get(JSON.stringify([productId, variantId ?? undefined])) ?? null)
          : image
            ? JSON.parse(image)
            : null,
        preview: row.preview.startsWith("message:") ? row.preview.slice(8) : (labels[row.preview] ?? row.preview),
        previewKind: row.preview.startsWith("message:") ? "message" : "event",
        previewSide: row.preview.startsWith("message:") ? (sellerWaiting ? "buyer" : "seller") : "system",
      }),
    );
  const last = rows.slice(0, 20).at(-1);
  return {
    chats,
    closedCount: rows[0]?.closedCount ?? 0,
    cursor:
      last && rows.length > 20
        ? `v2:${btoa(JSON.stringify([+last.writable, +last.waiting, last.lastAt, last.sortKey]))}`
        : undefined,
  };
}
