import { refreshTableCleanup } from "../modules/seller-tables/cleanup";
export const day = 86_400_000;
const batchSize = 100;

// Called only after a write created expiring work; repeated commands do not arm it.
export async function scheduleCleanup(storage: DurableObjectStorage, now = Date.now()) {
  const existing = await storage.getAlarm();
  if (existing === null || existing > now + day) await storage.setAlarm(now + day);
}
export function cleanupRecords(
  storage: DurableObjectStorage,
  now = Date.now(),
  maxTables = 4,
  schedule?: { tables: number },
) {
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
        `WITH table_work AS (SELECT coalesce((SELECT CAST(value AS INTEGER) FROM settings WHERE key='tables_cleanup_at'),0) AS at)
         SELECT table_work.at AS tables_cleanup,${statements.map(([table, where]) => `${table.startsWith("table_") ? `CASE WHEN table_work.at>0 AND table_work.at<=${now} THEN ` : ""}EXISTS(SELECT 1 FROM ${table} WHERE ${where})${table.startsWith("table_") ? " ELSE 0 END" : ""} AS ${table}`).join(",")} FROM table_work`,
        ...statements.flatMap(([, , bindings]) => [...bindings]),
      )
      .one();
    if (schedule) schedule.tables = due.tables_cleanup;
    const tableCleanup = due.tables_cleanup > 0 && due.tables_cleanup <= now;
    const limit = Math.max(0, maxTables - Number(tableCleanup));
    const expired = statements.filter(([table]) => due[table]);
    let more = expired.length > limit;
    for (const [table, where, bindings] of expired.slice(0, limit)) {
      const deleted = storage.sql.exec(
        `DELETE FROM ${table} WHERE rowid IN (SELECT rowid FROM ${table} WHERE ${where} LIMIT ${batchSize})`,
        ...bindings,
      );
      more ||= deleted.rowsWritten >= batchSize;
    }
    if (tableCleanup && maxTables > 0) {
      const next = refreshTableCleanup(storage);
      if (schedule) schedule.tables = next;
    }
    return more || (tableCleanup && maxTables === 0);
  });
}
export async function rescheduleCleanup(
  storage: DurableObjectStorage,
  more: boolean,
  now = Date.now(),
  tablesAt?: number,
) {
  if (more) return storage.setAlarm(now + 1000);
  const row = storage.sql
    .exec<Record<string, number | null>>(
      `SELECT
       ${tablesAt === undefined ? "(SELECT CAST(value AS INTEGER) FROM settings WHERE key='tables_cleanup_at')" : String(tablesAt)} AS tables_cleanup,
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
  const { tables_cleanup: tables, ...ordinary } = row;
  const ordinaryDue = Math.min(...Object.values(ordinary).filter((value) => value !== null));
  const due = Math.min(
    Number.isFinite(ordinaryDue) ? Math.min(ordinaryDue, now + day) : Infinity,
    tables && tables > 0 ? tables : Infinity,
  );
  if (!Number.isFinite(due)) await storage.deleteAlarm();
  else await storage.setAlarm(Math.max(now + 1000, due));
}
