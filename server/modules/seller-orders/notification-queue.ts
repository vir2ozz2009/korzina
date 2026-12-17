import type { Delivery } from "./notification-model";

// Finish the last recipient/order group at the batch boundary, so two due causes
// cannot become two separate external messages just because the queue is full.
export function notificationQueue(storage: DurableObjectStorage, now: number) {
  const projection = `SELECT e.*,d.recipient AS chat,d.attempts,d.bot FROM workday_notice_delivery d JOIN workday_notice e ON e.id=d.event
    WHERE e.legacy_event IS NULL AND e.kind<>'broadcast' AND (d.outcome IS NULL OR d.outcome='queued') AND d.due_at<=? AND e.expires_at>?`;
  const queue = storage.sql
    .exec<Delivery>(`${projection} ORDER BY d.recipient,e.order_number,d.due_at,e.rowid LIMIT 100`, now, now)
    .toArray();
  const last = queue.at(-1);
  if (last?.order_number) {
    const ids = new Set(queue.map((event) => JSON.stringify([event.id, event.chat])));
    const tail = storage.sql
      .exec<Delivery>(
        `${projection} AND d.recipient=? AND e.order_number=? ORDER BY d.due_at,e.rowid`,
        now,
        now,
        last.chat,
        last.order_number,
      )
      .toArray();
    queue.push(...tail.filter((event) => !ids.has(JSON.stringify([event.id, event.chat]))));
  }
  return queue;
}
