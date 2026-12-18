export const day = 86_400_000;
const batchSize = 100;

// Called only after a write created expiring work; repeated commands do not arm it.
export async function scheduleCleanup(storage: DurableObjectStorage, now = Date.now()) {
  const existing = await storage.getAlarm();
  if (existing === null || existing > now + day) await storage.setAlarm(now + day);
}
export function cleanupRecords(storage: DurableObjectStorage, now = Date.now(), maxTables = 4) {
  return storage.transactionSync(() => {
    const statements = [
      ["table_preview_rows", "preview IN (SELECT id FROM table_previews WHERE expires_at<=?)", [now]],
      [
        "table_previews",
        "expires_at<=? AND NOT EXISTS(SELECT 1 FROM table_preview_rows r WHERE r.preview=table_previews.id)",
        [now],
      ],
      ["table_base_rows", "base IN (SELECT id FROM table_bases WHERE expires_at<=?)", [now]],
      [
        "table_bases",
        "expires_at<=? AND NOT EXISTS(SELECT 1 FROM table_previews p WHERE p.base=table_bases.id) AND NOT EXISTS(SELECT 1 FROM table_base_rows r WHERE r.base=table_bases.id)",
        [now - day],
      ],
      [
        "table_import_changes",
        "history IN (SELECT id FROM table_import_history WHERE created_at<=?)",
        [now - 365 * day],
      ],
      [
        "table_import_history",
        "created_at<=? AND NOT EXISTS(SELECT 1 FROM table_import_changes c WHERE c.history=table_import_history.id)",
        [now - 365 * day],
      ],
      ["idempotency", "created_at<?", [now - day]],
      ["sessions", "expires_at<=?", [now]],
      ["receiving_seats", "expires_at<=?", [now]],
      ["customer_telegram_exchanges", "expires_at<=?", [now]],
      ["checkout_quotes", "expires_at<=?", [now]],
      ["checkout_receipts", "expires_at<=?", [now]],
      [
        "carts",
        "updated_at<? AND NOT EXISTS(SELECT 1 FROM sessions s WHERE s.subject=carts.customer AND s.expires_at>?)",
        [now - 30 * day, now],
      ],
    ] as const;
    const due = storage.sql
      .exec<Record<string, number>>(
        `SELECT ${statements.map(([table, where]) => `EXISTS(SELECT 1 FROM ${table} WHERE ${where}) AS ${table}`).join(",")}`,
        ...statements.flatMap(([, , bindings]) => [...bindings]),
      )
      .one();
    const expired = statements.filter(([table]) => due[table]);
    let more = expired.length > maxTables;
    for (const [table, where, bindings] of expired.slice(0, maxTables)) {
      const deleted = storage.sql.exec(
        `DELETE FROM ${table} WHERE rowid IN (SELECT rowid FROM ${table} WHERE ${where} LIMIT ${batchSize})`,
        ...bindings,
      );
      more ||= deleted.rowsWritten >= batchSize;
    }
    return more;
  });
}
export async function rescheduleCleanup(storage: DurableObjectStorage, more: boolean, now = Date.now()) {
  if (more) return storage.setAlarm(now + 1000);
  const row = storage.sql
    .exec<Record<string, number | null>>(
      `SELECT
       (SELECT MIN(expires_at) FROM table_previews) AS table_previews,
       (SELECT MIN(expires_at)+${day} FROM table_bases) AS table_bases,
       (SELECT MIN(expires_at) FROM table_bases b WHERE EXISTS(SELECT 1 FROM table_base_rows r WHERE r.base=b.id)) AS table_rows,
       (SELECT MIN(created_at)+${365 * day} FROM table_import_history) AS table_history,
       (SELECT MIN(created_at)+${day} FROM idempotency) AS commands,
       (SELECT MIN(expires_at) FROM sessions) AS sessions,
       (SELECT MIN(expires_at) FROM media) AS media,
       (SELECT MIN(expires_at) FROM receiving_seats) AS seats,
       (SELECT MIN(expires_at) FROM customer_telegram_exchanges) AS exchanges,
       (SELECT MIN(expires_at) FROM checkout_quotes) AS checkout_quotes,
       (SELECT MIN(expires_at) FROM checkout_receipts) AS checkout_receipts,
       (SELECT MIN(updated_at)+${30 * day} FROM carts WHERE NOT EXISTS(
         SELECT 1 FROM sessions s WHERE s.subject=carts.customer AND s.expires_at>?)) AS cart_drafts`,
      now,
    )
    .one();
  const due = Math.min(...Object.values(row).filter((value) => value !== null));
  if (!Number.isFinite(due)) await storage.deleteAlarm();
  else await storage.setAlarm(Math.max(now + 1000, Math.min(due, now + day)));
}
