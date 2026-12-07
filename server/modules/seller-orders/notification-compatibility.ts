// Adopt only unfinished claims delegated to the old Worker. Terminal/unknown outcomes never re-arm.
export function adoptLegacyNotifications(storage: DurableObjectStorage) {
  const sql = storage.sql;
  const queued = sql
    .exec<{ event_key: string; legacy_event: string; recipient: string }>(
      "SELECT event_key,legacy_event,recipient FROM order_notification_outbox WHERE runtime=0 ORDER BY rowid LIMIT 40",
    )
    .toArray();
  const projected = sql
    .exec<{ id: string; legacy_event: string; recipient: string }>(
      `SELECT e.id,e.legacy_event,d.recipient FROM workday_notice e JOIN workday_notice_delivery d ON d.event=e.id
       WHERE e.legacy_event IS NOT NULL ORDER BY e.legacy_event,e.id,d.recipient LIMIT 40`,
    )
    .toArray();
  if (!queued.length && !projected.length) return false;
  storage.transactionSync(() => {
    for (const row of queued) {
      // Deleting a current-runtime entry is a queue transfer, not the old Worker's send claim.
      sql.exec("UPDATE order_notification_outbox SET runtime=17 WHERE event_key=?", row.event_key);
      sql.exec("DELETE FROM order_notification_outbox WHERE event_key=?", row.event_key);
      sql.exec(
        "UPDATE workday_notice_delivery SET outcome=NULL,reason=NULL WHERE event=? AND recipient=? AND outcome='legacy'",
        row.legacy_event,
        row.recipient,
      );
    }
    for (const row of projected) {
      sql.exec(
        "UPDATE workday_notice_delivery SET outcome=NULL,reason=NULL WHERE event=? AND recipient=? AND outcome='legacy'",
        row.legacy_event,
        row.recipient,
      );
      // Detach before retiring the projection, so its trigger cannot supersede the original claim.
      sql.exec("UPDATE workday_notice SET legacy_event=NULL WHERE id=?", row.id);
      sql.exec(
        "UPDATE workday_notice_delivery SET outcome='superseded' WHERE event=? AND recipient=? AND outcome IS NULL",
        row.id,
        row.recipient,
      );
    }
  });
  return queued.length === 40 || projected.length === 40;
}
