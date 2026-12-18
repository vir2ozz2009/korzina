export const tableCleanupKey = "tables_cleanup_at";
export function armTableCleanup(storage: DurableObjectStorage, at: number) {
  storage.sql.exec(
    `INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=
    CASE WHEN CAST(settings.value AS INTEGER)>0 THEN min(CAST(settings.value AS INTEGER),CAST(excluded.value AS INTEGER)) ELSE excluded.value END`,
    tableCleanupKey,
    String(at),
  );
}
// Only after a due batch; ordinary shop cleanup reads the cached deadline instead of these tables.
export function refreshTableCleanup(storage: DurableObjectStorage) {
  return storage.sql
    .exec<{ at: number }>(
      `UPDATE settings SET value=CAST(coalesce((SELECT min(at) FROM (
    SELECT min(expires_at) AS at FROM table_previews
    UNION ALL SELECT min(expires_at)+86400000 FROM table_bases
    UNION ALL SELECT min(expires_at) FROM table_bases b WHERE EXISTS(SELECT 1 FROM table_base_rows r WHERE r.base=b.id)
    UNION ALL SELECT min(created_at)+31536000000 FROM table_import_history
  )),0) AS TEXT) WHERE key=? RETURNING CAST(value AS INTEGER) AS at`,
      tableCleanupKey,
    )
    .one().at;
}
