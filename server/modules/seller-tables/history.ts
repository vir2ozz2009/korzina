import type { TableChange } from "../../../src/shared/contracts/seller-tables";

export function tableAudit(
  storage: DurableObjectStorage,
  filters: { section?: string; actor?: string; from?: number; until?: number; cursor?: string },
) {
  if (filters.section && filters.section !== "products") return [];
  const clauses: string[] = [],
    values: SqlStorageValue[] = [];
  if (filters.actor) {
    clauses.push("actor=?");
    values.push(filters.actor);
  }
  if (filters.from !== undefined) {
    clauses.push("created_at>=?");
    values.push(filters.from);
  }
  if (filters.until !== undefined) {
    clauses.push("created_at<?");
    values.push(filters.until);
  }
  if (filters.cursor) {
    const [time, id] = filters.cursor.split(":");
    clauses.push("(created_at,id)<(?,?)");
    values.push(Number(time), id);
  }
  const rows = storage.sql
    .exec<{ id: string; actor: string; createdAt: number; added: number; changed: number }>(
      `SELECT id,actor,created_at AS createdAt,added,changed FROM table_import_history ${clauses.length ? `WHERE ${clauses.join(" AND ")}` : ""} ORDER BY created_at DESC,id DESC LIMIT 51`,
      ...values,
    )
    .toArray();
  return rows.map(({ added, changed, ...r }) => ({
    ...r,
    action: "products.table_import",
    change: { added, changed, tableImportId: r.id },
  }));
}
export function tableAuditChanges(storage: DurableObjectStorage, id: string, after: number) {
  const rows = storage.sql
    .exec<{ position: number; data: string }>(
      "SELECT position,data FROM table_import_changes WHERE history=? AND position>? ORDER BY position LIMIT 51",
      id,
      after,
    )
    .toArray();
  return {
    changes: rows.slice(0, 50).map((r) => JSON.parse(r.data) as TableChange),
    next: rows.length > 50 ? rows[49].position : undefined,
  };
}

export function historyChange(change: TableChange) {
  const safe = (value: unknown) => (typeof value === "string" ? value.replace(/https?:\/\/\S+/giu, "[ссылка]") : value);
  return Object.fromEntries(Object.entries(change).map(([key, value]) => [key, safe(value)]));
}
