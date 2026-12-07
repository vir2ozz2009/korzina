// Keep terminal identities and outcomes, but retire attempt/window details in bounded batches.
export function cleanupNotificationRecords(storage: DurableObjectStorage, now: number) {
  const rows = storage.sql
    .exec<{ id: string }>(
      `SELECT id FROM workday_notice e WHERE expanded=1 AND expires_at<=? AND NOT EXISTS(SELECT 1 FROM workday_notice_delivery d WHERE d.event=e.id AND (d.outcome IS NULL OR d.outcome='queued')) LIMIT 100`,
      now,
    )
    .toArray();
  if (!rows.length) return;
  const ids = JSON.stringify(rows.map((row) => row.id));
  storage.transactionSync(() => {
    storage.sql.exec(
      "UPDATE workday_notice_delivery SET attempts=0,operation=NULL WHERE event IN (SELECT value FROM json_each(?))",
      ids,
    );
    storage.sql.exec(
      "UPDATE workday_notice SET expires_at=9223372036854775807,created_at=0,due_at=0,product=NULL,variant=NULL,actor=NULL,amount=0,currency='' WHERE id IN (SELECT value FROM json_each(?))",
      ids,
    );
  });
}
