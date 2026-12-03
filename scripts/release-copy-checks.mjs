import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { DatabaseSync } from "node:sqlite";

const identifier = (s) => `"${s.replaceAll('"', '""')}"`;
const unpack = (v) => (typeof v === "object" && v !== null ? new Uint8Array(v.bytes) : v);
export const hash = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex");

export async function restorePlatform(db, platform) {
  const schema = JSON.parse(platform.schema);
  const statements = schema
    .filter((r) => r.type === "table" && r.name !== "sqlite_sequence")
    .concat(schema.filter((r) => r.type !== "table"))
    .map((r) => db.prepare(r.sql));
  for (const t of platform.tables) {
    if (t.name === "sqlite_sequence") statements.push(db.prepare("DELETE FROM sqlite_sequence"));
    for (const row of t.rows)
      statements.push(
        db
          .prepare(
            `INSERT INTO ${identifier(t.name)} (${t.columns.map(identifier).join(",")}) VALUES (${row.map(() => "?").join(",")})`,
          )
          .bind(...row.map(unpack)),
      );
  }
  await db.batch([db.prepare("PRAGMA defer_foreign_keys=ON"), ...statements]);
}
export async function originalRows(active, snapshot) {
  for (const t of snapshot.tables) {
    if (!t.rows.length && !t.columns.length) continue;
    const actual = await active.sql.exec(`SELECT ${t.columns.map(identifier).join(",")} FROM ${identifier(t.name)}`);
    const rows = actual
      .map((r) => t.columns.map((c) => r[c]))
      .map(JSON.stringify)
      .sort();
    const expected = t.rows.map(JSON.stringify).sort();
    // Migration bookkeeping is append-only; all previous entries must survive.
    if (t.name === "__drizzle_migrations")
      assert.ok(
        expected.every((r) => rows.includes(r)),
        "Old migration entries preserved",
      );
    else assert.equal(hash(rows), hash(expected), `Existing rows unchanged: ${t.name}`);
  }
}
export async function platformRows(active, platform) {
  for (const t of platform.tables) {
    if (!t.columns.length) continue;
    const actual = (
      await active.bindings.PLATFORM.prepare(
        `SELECT ${t.columns.map(identifier).join(",")} FROM ${identifier(t.name)}`,
      ).all()
    ).results;
    assert.equal(
      hash(actual.map((r) => JSON.stringify(t.columns.map((c) => r[c]))).sort()),
      hash(t.rows.map(JSON.stringify).sort()),
      `Existing platform columns unchanged: ${t.name}`,
    );
  }
}

// Separate exact SQL timing excludes Worker restart, RPC and snapshot serialization.
export function benchmarkHistory(snapshot, sourceDir) {
  const db = new DatabaseSync(":memory:");
  try {
    const schema = JSON.parse(snapshot.schema);
    for (const item of schema.filter((r) => r.type === "table" && r.name !== "sqlite_sequence")) {
      // FTS creates its own shadow tables with reserved names.
      if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name=?").get(item.name)) db.exec(item.sql);
    }
    db.exec("BEGIN; PRAGMA defer_foreign_keys=ON;");
    for (const t of snapshot.tables
      .filter((t) => t.name !== "sqlite_sequence")
      .concat(snapshot.tables.filter((t) => t.name === "sqlite_sequence"))) {
      if (t.name === "sqlite_sequence") db.exec("DELETE FROM sqlite_sequence");
      if (!t.rows.length) continue;
      const insert = db.prepare(
        `INSERT INTO ${identifier(t.name)} (${t.columns.map(identifier).join(",")}) VALUES (${t.columns.map(() => "?").join(",")})`,
      );
      for (const row of t.rows) insert.run(...row.map(unpack));
    }
    for (const item of schema.filter((r) => r.type !== "table")) db.exec(item.sql);
    db.exec("COMMIT");
    const times = {};
    for (const name of [
      "0040_favorite_product.sql",
      "0041_favorite_product_purchase_history.sql",
      "0042_favorite_product_purchase_repair.sql",
    ]) {
      const sql = fs.readFileSync(path.join(sourceDir, "server/shop/migrations", name), "utf8");
      const started = performance.now();
      db.exec(sql);
      times[name] = Math.round((performance.now() - started) * 100) / 100;
    }
    for (const t of snapshot.tables) {
      if (!t.columns.length) continue;
      const rows = db.prepare(`SELECT ${t.columns.map(identifier).join(",")} FROM ${identifier(t.name)}`).all();
      assert.equal(
        hash(rows.map((r) => JSON.stringify(t.columns.map((c) => r[c]))).sort()),
        hash(t.rows.map(JSON.stringify).sort()),
        `SQL timing copy preserved: ${t.name}`,
      );
    }
    return times;
  } finally {
    db.close();
  }
}
