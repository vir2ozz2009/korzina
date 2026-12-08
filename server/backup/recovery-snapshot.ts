import type { Snapshot } from "./snapshot";

export function canonicalSnapshot(snapshot: Snapshot) {
  return JSON.stringify({
    ...snapshot,
    tables: snapshot.tables
      .map((t) => ({ ...t, rows: t.rows.map((r) => JSON.stringify(r)).sort() }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  });
}
export async function snapshotDigest(snapshot: Snapshot) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalSnapshot(snapshot)));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// Replaying storage is not replaying effects. Preserve orders, payments and idempotency;
// suppress queued deliveries and advance the new-order notification watermark.
export function recoveredSnapshot(snapshot: Snapshot, catalogVersion?: number): Snapshot {
  const copy = structuredClone(snapshot);
  const table = (name: string) => copy.tables.find((t) => t.name === name);
  const outbox = table("order_notification_outbox");
  if (outbox) outbox.rows = [];
  const regular = table("regular_subscriptions");
  if (regular)
    for (const row of regular.rows) {
      row[regular.columns.indexOf("processed")] = 1;
      row[regular.columns.indexOf("due_at")] = null;
    }
  const notices = table("workday_notice");
  if (notices) for (const row of notices.rows) row[notices.columns.indexOf("expanded")] = 1;
  const deliveries = table("workday_notice_delivery");
  if (deliveries)
    for (const row of deliveries.rows)
      if (
        row[deliveries.columns.indexOf("outcome")] === null ||
        row[deliveries.columns.indexOf("outcome")] === "queued" ||
        row[deliveries.columns.indexOf("outcome")] === "sending"
      )
        row[deliveries.columns.indexOf("outcome")] = "revoked";
  const receipts = table("broadcast_receipts");
  if (receipts)
    for (const row of receipts.rows)
      if (row[receipts.columns.indexOf("delete_outcome")] === "queued")
        row[receipts.columns.indexOf("delete_outcome")] = "unknown";
  const products = table("products");
  if (products && products.columns.includes("stock_notices"))
    for (const row of products.rows) row[products.columns.indexOf("stock_notices")] = null;
  const actions = table("notification_actions");
  if (actions) actions.rows = [];
  const settings = table("settings");
  const orders = table("order_outbox");
  if (settings) {
    const value = settings.columns.indexOf("value"),
      key = settings.columns.indexOf("key");
    const watermark = Math.max(
      0,
      ...(orders?.rows.map((row) => Number(row[orders.columns.indexOf("order_number")])) ?? []),
    );
    const existing = settings.rows.find((r) => r[key] === "seller_notification_watermark");
    if (existing) existing[value] = String(watermark);
    else {
      const row = settings.columns.map(() => null) as (typeof settings.rows)[number];
      row[key] = "seller_notification_watermark";
      row[value] = String(watermark);
      settings.rows.push(row);
    }
  }
  const orderTable = table("orders");
  if (settings && orderTable)
    for (const row of orderTable.rows) {
      const work = JSON.parse(String(row[orderTable.columns.indexOf("fulfillment_state")] ?? "{}"));
      if (!work.composition?.expiresAt) continue;
      const marker = `recovery-composition:${row[orderTable.columns.indexOf("number")]}:${work.composition.id}`;
      if (!settings.rows.some((r) => r[settings.columns.indexOf("key")] === marker)) {
        const item = settings.columns.map(() => null) as (typeof settings.rows)[number];
        item[settings.columns.indexOf("key")] = marker;
        item[settings.columns.indexOf("value")] = "1";
        settings.rows.push(item);
      }
    }
  const catalog = table("catalog_state");
  if (catalog && catalogVersion !== undefined && catalog.rows[0])
    catalog.rows[0][catalog.columns.indexOf("version")] = catalogVersion;
  return copy;
}
// These tables grant current access or prevent replay of already completed commands.
// Rolling them back would revive revoked sessions or repeat a payment/order mutation.
export function recoverLiveSnapshot(snapshot: Snapshot, live: Snapshot): Snapshot {
  const copy = structuredClone(snapshot);
  for (const name of [
    "sessions",
    "customer_telegram_exchanges",
    "idempotency",
    "regular_subscriptions",
    "promo_preferences",
    "notification_channels",
    "notification_cards",
  ]) {
    const target = copy.tables.find((t) => t.name === name),
      current = live.tables.find((t) => t.name === name);
    if (target) target.rows = structuredClone(current?.rows ?? []);
  }
  for (const table of copy.tables) if (["checkout_quotes", "checkout_receipts"].includes(table.name)) table.rows = [];
  const sequences = copy.tables.find((t) => t.name === "sqlite_sequence"),
    current = live.tables.find((t) => t.name === "sqlite_sequence");
  if (sequences && current)
    for (const row of current.rows) {
      const saved = sequences.rows.find((r) => r[0] === row[0]);
      if (saved) saved[1] = Math.max(Number(saved[1]), Number(row[1]));
      else sequences.rows.push(structuredClone(row));
    }
  return recoveredSnapshot(copy);
}

// Fingerprint business data independently of preserved live credentials and concurrency metadata.
export async function recoveryDataDigest(snapshot: Snapshot) {
  const copy = recoveredSnapshot(snapshot, 0);
  const runtime = new Set([
    "sessions",
    "customer_telegram_exchanges",
    "idempotency",
    "sqlite_sequence",
    "regular_subscriptions",
    "checkout_quotes",
    "checkout_receipts",
  ]);
  copy.tables = copy.tables.filter((t) => !runtime.has(t.name));
  const settings = copy.tables.find((t) => t.name === "settings");
  if (settings)
    settings.rows = settings.rows.filter(
      (row) => !String(row[settings.columns.indexOf("key")]).startsWith("recovery-composition:"),
    );
  return snapshotDigest(copy);
}
