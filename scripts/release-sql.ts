import { constants, type DatabaseSync } from "node:sqlite";

// Split only outside SQLite literals/identifiers; comments cannot hide a second
// statement. Trigger bodies are deliberately unsupported outside the pinned file.
export function migrationStatements(source: string): string[] {
  const statements: string[] = [];
  let sql = "";
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === "-" && source[i + 1] === "-") {
      while (i < source.length && source[i] !== "\n") i++;
      sql += " ";
    } else if (ch === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      if (end < 0) throw new Error("Незавершённый SQL-комментарий");
      i = end + 1;
      sql += " ";
    } else if (["'", '"', "`", "["].includes(ch)) {
      const end = ch === "[" ? "]" : ch;
      sql += ch;
      let closed = false;
      while (++i < source.length) {
        sql += source[i];
        if (source[i] !== end) continue;
        if (end !== "]" && source[i + 1] === end) sql += source[++i];
        else {
          closed = true;
          break;
        }
      }
      if (!closed) throw new Error("Незавершённый SQL-литерал");
    } else if (ch === ";") {
      if (sql.trim()) statements.push(sql.trim());
      sql = "";
    } else sql += ch;
  }
  if (sql.trim()) statements.push(sql.trim());
  return statements;
}

// SQLite resolves the real write target, including CTEs, UPSERT and aliases.
// No regex-based extraction of an INSERT/UPDATE target grants permission.
export function applyNewTableSql(db: DatabaseSync, sql: string, created: Set<string>, index = false): void {
  if (!index && !/^(?:INSERT\s+INTO\b|UPDATE\s+|WITH\s+)/i.test(sql))
    throw new Error("Разрешены только INSERT/UPDATE новых таблиц");
  // REPLACE can delete conflicting rows without a DELETE authorizer callback.
  if (/\bREPLACE\b/i.test(sql)) throw new Error("REPLACE не разрешён");
  db.setAuthorizer((action, arg1, arg2, database) => {
    const main = database === "main";
    if ([constants.SQLITE_SELECT, constants.SQLITE_RECURSIVE].includes(action)) return constants.SQLITE_OK;
    if (action === constants.SQLITE_READ && main) return constants.SQLITE_OK;
    if (action === constants.SQLITE_FUNCTION && arg2 !== "load_extension") return constants.SQLITE_OK;
    if (index) {
      if (action === constants.SQLITE_CREATE_INDEX && main && created.has(String(arg2).toLowerCase()))
        return constants.SQLITE_OK;
      if (action === constants.SQLITE_INSERT && main && arg1 === "sqlite_master") return constants.SQLITE_OK;
      if (action === constants.SQLITE_REINDEX) return constants.SQLITE_OK;
    } else if (
      [constants.SQLITE_INSERT, constants.SQLITE_UPDATE].includes(action) &&
      main &&
      created.has(String(arg1).toLowerCase())
    )
      return constants.SQLITE_OK;
    return constants.SQLITE_DENY;
  });
  try {
    db.exec(sql);
  } finally {
    db.setAuthorizer(null);
  }
}
