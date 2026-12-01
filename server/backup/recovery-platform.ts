import { identifier, type Snapshot, snapshotPlatform } from "./snapshot";

// Authentication grants/tokens, global accounts, audit and command history are never rolled back.
const scopedTables = new Set([
  "domains",
  "memberships",
  "feature_overrides",
  "shop_bots",
  "staff_bot_chats",
  "staff_role_notifications",
  "platform_order_events",
]);
const retainedTables = new Set([
  "invitations",
  "staff_invitations",
  "seller_sessions",
  "seller_exchanges",
  "demo_seed_queue",
  "platform_audit",
]);
export function shopPlatform(snapshot: Snapshot, shop: string): Snapshot {
  for (const t of snapshot.tables)
    if (t.columns.includes("shop_id") && !scopedTables.has(t.name) && !retainedTables.has(t.name))
      throw new Error(`Unsupported shop table: ${t.name}`);
  const tables = snapshot.tables.map((t) => ({
    ...t,
    rows:
      t.name === "shops"
        ? t.rows.filter((r) => r[t.columns.indexOf("id")] === shop)
        : scopedTables.has(t.name)
          ? t.rows.filter((r) => r[t.columns.indexOf("shop_id")] === shop)
          : [],
  }));
  if (tables.find((t) => t.name === "shops")?.rows.length !== 1) throw new Error("Shop missing from backup");
  const accountIds = new Set(
    tables.flatMap((t) =>
      t.columns.includes("account_id") ? t.rows.map((r) => r[t.columns.indexOf("account_id")]) : [],
    ),
  );
  const accounts = snapshot.tables.find((t) => t.name === "accounts");
  const selected = tables.find((t) => t.name === "accounts");
  if (accounts && selected)
    selected.rows = accounts.rows.filter((r) => accountIds.has(r[accounts.columns.indexOf("id")]));
  return { ...snapshot, tables: tables.map((t) => (t.rows.length ? t : { ...t, columns: [] })) };
}
// Concurrency tokens and externally configured Telegram bindings cannot be rolled back.
export function liveShopPlatform(saved: Snapshot, current: Snapshot): Snapshot {
  const copy = structuredClone(saved);
  const table = (name: string) => copy.tables.find((t) => t.name === name);
  for (const name of ["shop_bots", "staff_bot_chats"]) {
    const live = current.tables.find((t) => t.name === name),
      target = table(name);
    if (live && target) {
      target.columns = live.columns;
      target.rows = structuredClone(live.rows);
    }
  }
  for (const name of ["shops", "memberships"]) {
    const target = table(name),
      live = current.tables.find((t) => t.name === name);
    if (!target || !live) continue;
    const identity = name === "shops" ? "id" : "account_id";
    for (const row of target.rows) {
      const previous = live.rows.find(
        (r) => r[live.columns.indexOf(identity)] === row[target.columns.indexOf(identity)],
      );
      row[target.columns.indexOf("version")] =
        Math.max(
          Number(row[target.columns.indexOf("version")]),
          Number(previous?.[live.columns.indexOf("version")] ?? -1),
        ) + 1;
      if (name === "shops")
        row[target.columns.indexOf("bot_username")] = previous?.[live.columns.indexOf("bot_username")] ?? null;
    }
  }
  const accounts = table("accounts"),
    liveAccounts = current.tables.find((t) => t.name === "accounts");
  if (accounts && liveAccounts)
    for (const row of liveAccounts.rows)
      if (!accounts.rows.some((r) => r[0] === row[0])) {
        accounts.columns = liveAccounts.columns;
        accounts.rows.push(structuredClone(row));
      }
  return copy;
}

function statements(db: D1Database, snapshot: Snapshot, shop: string) {
  const result: D1PreparedStatement[] = [db.prepare("PRAGMA defer_foreign_keys=ON")];
  for (const table of snapshot.tables.filter((t) => scopedTables.has(t.name)))
    result.push(db.prepare(`DELETE FROM ${identifier(table.name)} WHERE shop_id=?`).bind(shop));
  for (const table of snapshot.tables
    .filter((t) => ["accounts", "shops"].includes(t.name) || scopedTables.has(t.name))
    .sort((a, b) => (a.name === "accounts" ? -1 : b.name === "accounts" ? 1 : a.name === "shops" ? -1 : 1))) {
    for (const row of table.rows) {
      const names = table.columns.map(identifier);
      const conflict =
        table.name === "accounts"
          ? " ON CONFLICT(id) DO NOTHING"
          : table.name === "shops"
            ? ` ON CONFLICT(id) DO UPDATE SET ${names
                .filter((n) => n !== '"id"')
                .map((n) => `${n}=excluded.${n}`)
                .join(",")}`
            : "";
      result.push(
        db
          .prepare(
            `INSERT INTO ${identifier(table.name)} (${names.join(",")}) VALUES (${names.map(() => "?").join(",")})${conflict}`,
          )
          .bind(...row.map((v) => (typeof v === "object" && v !== null ? v.bytes : v))),
      );
    }
  }
  return result;
}
// The assertion is in the same D1 transaction as replacement. Any concurrent registry/rights
// edit aborts the batch, rather than overwriting it between a JS read and a later write.
export async function applyShopPlatform(
  db: D1Database,
  desired: Snapshot,
  shop: string,
  expected: Snapshot,
  operation: string,
) {
  desired = liveShopPlatform(desired, expected);
  const marker = `shop-recovery-applied:${operation}`;
  if (await db.prepare("SELECT 1 FROM platform_settings WHERE key=?").bind(marker).first()) return;
  const guards: D1PreparedStatement[] = [];
  for (const t of expected.tables.filter((t) => t.name === "shops" || scopedTables.has(t.name))) {
    const columns = t.columns;
    if (!columns.length) {
      guards.push(
        db
          .prepare(
            `INSERT INTO platform_settings(key,value) SELECT ?,NULL WHERE EXISTS(SELECT 1 FROM ${identifier(t.name)} WHERE shop_id=?)`,
          )
          .bind(`recovery-guard:${operation}`, shop),
      );
      continue;
    }
    const names = columns.map(identifier).join(",");
    const actual = `SELECT ${names} FROM ${identifier(t.name)} WHERE ${t.name === "shops" ? "id" : "shop_id"}=?`;
    const encoded = t.rows.map((row) => JSON.stringify(row));
    const wanted = `SELECT ${columns.map((_, i) => `json_extract(value,'$[${i}]')`).join(",")} FROM json_each(?)`;
    for (const reverse of [false, true])
      guards.push(
        db
          .prepare(
            `INSERT INTO platform_settings(key,value) SELECT ?,NULL WHERE EXISTS(${reverse ? wanted : actual} EXCEPT ${reverse ? actual : wanted})`,
          )
          .bind(
            `recovery-guard:${operation}`,
            ...(reverse
              ? [JSON.stringify(encoded.map((r) => JSON.parse(r))), shop]
              : [shop, JSON.stringify(encoded.map((r) => JSON.parse(r)))]),
          ),
      );
  }
  const accounts = desired.tables.find((t) => t.name === "accounts");
  if (accounts)
    for (const row of accounts.rows) {
      const id = row[accounts.columns.indexOf("id")];
      const conditions = accounts.columns
        .filter((c) => c !== "id")
        .map((c) => `${identifier(c)} IS NOT ?`)
        .join(" OR ");
      guards.push(
        db
          .prepare(
            `INSERT INTO platform_settings(key,value) SELECT ?,NULL FROM accounts WHERE id=? AND (${conditions})`,
          )
          .bind(`recovery-guard:${operation}`, id, ...row.filter((_, i) => accounts.columns[i] !== "id")),
      );
    }
  await db.batch([
    ...guards,
    ...statements(db, desired, shop),
    db.prepare("INSERT INTO platform_settings(key,value) VALUES(?,?)").bind(marker, shop),
  ]);
}
export async function stageShopPlatform(db: D1Database, snapshot: Snapshot, shop: string) {
  const current = await snapshotPlatform(db);
  if (!current.tables.length) {
    const schema = JSON.parse(snapshot.schema) as { type: string; name: string; sql: string }[];
    await db.batch(
      schema.filter((s) => s.type === "table" && s.name !== "sqlite_sequence").map((s) => db.prepare(s.sql)),
    );
    await db.batch(schema.filter((s) => s.type !== "table").map((s) => db.prepare(s.sql)));
  }
  const initialized = await snapshotPlatform(db);
  if (initialized.schema !== snapshot.schema) throw new Error("Restore platform schema mismatch");
  await db.batch(statements(db, snapshot, shop));
  return shopPlatform(await snapshotPlatform(db), shop);
}
