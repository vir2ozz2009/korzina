import type { ApplicationEvent } from "../../../src/shared/contracts/made-to-order";
import { ApiError } from "../../../src/shared/errors";
import type { ChatActor } from "../order-chat/access";

export function attachApplicationPhoto(storage: DurableObjectStorage, actor: ChatActor, mediaId?: string) {
  if (!mediaId) return;
  if (
    !storage.sql.exec(
      `UPDATE media SET status='attached',expires_at=NULL WHERE id=? AND owner=? AND purpose='chat'
     AND status='temp' AND ready=1 AND expires_at>? AND mime='image/webp'`,
      mediaId,
      actor.side === "seller" ? `seller:${actor.id}` : actor.id,
      Date.now(),
    ).rowsWritten
  )
    throw new ApiError("FORBIDDEN", "Добавьте фото ещё раз");
}
export function applicationEvent(
  storage: DurableObjectStorage,
  id: string,
  actor: ChatActor | { side: "system"; id: string },
  kind: ApplicationEvent["kind"],
  details: Omit<Partial<ApplicationEvent>, "id" | "side" | "createdAt" | "kind">,
  now = Date.now(),
) {
  const event = storage.sql
    .exec<{ id: number }>(
      "INSERT INTO application_events(application_id,actor,side,kind,details,created_at) VALUES(?,?,?,?,?,?) RETURNING id",
      id,
      actor.id,
      actor.side,
      kind,
      JSON.stringify(details),
      now,
    )
    .one().id;
  const preview =
    kind === "message"
      ? `message:${(details.text || "Фото").slice(0, 120)}`
      : kind === "offer"
        ? "Предложение цены"
        : kind === "ordered"
          ? `Оформлен заказ №${details.order}`
          : kind === "closed"
            ? "Заявка закрыта"
            : "Заказ отменён";
  storage.sql.exec(
    `UPDATE applications SET revision=revision+1,last_at=?,last_side=?,preview=?,
     buyer_unread=buyer_unread+?,seller_unread=seller_unread+? WHERE id=?`,
    now,
    actor.side,
    preview,
    Number(actor.side !== "buyer"),
    Number(actor.side !== "seller"),
    id,
  );
  if (actor.side !== "system" || kind === "ordered")
    storage.sql.exec(
      `INSERT INTO product_messages_outbox(id,recipient,kind,source,details,due_at,created_at)
     SELECT ?,CASE WHEN ?='buyer' THEN '*' ELSE customer END,'application',id,
     json_object('name',name,'first',?,'offer',?,'seller',?,'event',?,'text',?,'order',?),?,? FROM applications WHERE id=?`,
      `application:${event}`,
      actor.side,
      Number(
        kind === "message" &&
          !storage.sql
            .exec("SELECT 1 FROM application_events WHERE application_id=? AND id<? LIMIT 1", id, event)
            .toArray().length,
      ),
      Number(kind === "offer"),
      Number(actor.side === "buyer"),
      kind,
      details.text || "Фото",
      details.order ?? null,
      now,
      now,
      id,
    );
  return event;
}
