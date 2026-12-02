// Isolated proof for 51343695 -> bed00f6 -> 51343695; never connects to production.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Miniflare } from "miniflare";
import { createFixture } from "./release-isolation-fixture.mjs";

const [oldSource, nextSource, reportFile] = process.argv.slice(2);
assert.ok(oldSource && nextSource && reportFile, "Usage: <51343695 checkout> <bed00f6 checkout> <report.json>");
const oldSha = "51343695b64a5ab52fa5c0ec9f0c673ee6deefe9";
const nextSha = "bed00f6b7a6ab5adb8b240820ae19a91aa7ea217";
for (const [root, sha] of [
  [oldSource, oldSha],
  [nextSource, nextSha],
]) {
  assert.equal(execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { encoding: "utf8" }).trim(), sha);
  assert.equal(
    execFileSync("git", ["-C", root, "status", "--porcelain", "--", ".", ":(exclude)node_modules"], {
      encoding: "utf8",
    }),
    "",
  );
}
const shopId = "release-isolation";
const slug = shopId;
const origin = `https://${slug}.korzina.app`;
const token = "b".repeat(64);
const base = fs.mkdtempSync(path.join(tmpdir(), "cashback-rollback-"));
const report = { oldSha, nextSha, checks: [], outboundIntercepted: 0, networkRequestsSent: 0 };
const pass = (name) => {
  report.checks.push(name);
  console.log("PASS", name);
};
let mf;
const fixture = (root) =>
  createFixture({
    folders: { "stable-b": path.join(root, ".cloudflare/output/v1") },
    sourceDir: oldSource,
    shopId,
    slug,
    outbound: [],
    telegram: [],
    runtime: () => mf,
  });
const old = fixture(oldSource);
const next = fixture(nextSource);
const runtime = {
  unsafeInspectDurableObjects: true,
  telemetry: { enabled: false },
  resourcePersistencePath: base,
};
async function start(f) {
  const worker = f.worker("stable-b");
  worker.dev.outboundService.handler = async () => {
    report.outboundIntercepted++;
    throw new Error("All outbound network is forbidden in the rollback proof");
  };
  const options = { ...runtime, workers: [worker] };
  if (mf) await mf.setOptions(options);
  else mf = new Miniflare(options);
  await mf.ready;
  return {
    app: await mf.getWorker("korzina-stable"),
    bindings: await mf.getBindings("korzina-stable"),
    sql: await mf.unsafeGetDurableObjectStorage("korzina-stable", "Shop", { name: shopId }),
  };
}
async function cart(app, input) {
  const response = await app.fetch(`${origin}/api/cart`, {
    method: input ? "POST" : "GET",
    headers: {
      Cookie: `korzina_customer_${shopId}=${token}`,
      ...(input ? { "Content-Type": "application/json", "Idempotency-Key": randomUUID() } : {}),
    },
    ...(input ? { body: JSON.stringify(input) } : {}),
  });
  assert.equal(response.status, 200, await response.clone().text());
  return response.json();
}
async function page(app, sha) {
  const response = await app.fetch(`${origin}/`);
  assert.equal(response.status, 200);
  assert.ok((await response.text()).includes(`name="build-revision" content="${sha}"`));
}
async function preserved({ sql, bindings }, cashback = true) {
  const tables = [
    "orders",
    "sessions",
    ...(cashback ? ["cashback_accounts", "cashback_events", "cashback_orders"] : []),
  ];
  const result = {};
  for (const table of tables) result[table] = await sql.exec(`SELECT * FROM ${table} ORDER BY rowid`);
  result.setting = await sql.exec("SELECT value FROM settings WHERE key='rollback-sentinel'");
  if (cashback) result.selection = await sql.exec("SELECT customer,cashback_selection FROM carts ORDER BY customer");
  result.memberships = (
    await bindings.PLATFORM.prepare("SELECT * FROM memberships ORDER BY shop_id,account_id").all()
  ).results;
  result.media = await (await bindings.MEDIA.get("rollback-sentinel")).text();
  return result;
}
try {
  let active = await start(old);
  const seeded = await old.seed(active.bindings, "Stable B");
  await active.sql.exec(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES(?,?,'guest',?)",
    createHash("sha256").update(token).digest("hex"),
    "local-fixture",
    Date.now() + 3600000,
  );
  await active.sql.exec("INSERT INTO settings(key,value) VALUES('rollback-sentinel','preserve-settings')");
  await active.bindings.MEDIA.put("rollback-sentinel", "preserve-media");
  await page(active.app, oldSha);
  const empty = await cart(active.app);
  const before = await cart(active.app, { variantId: "isolation-sku", quantity: 1, expectedRevision: empty.revision });
  assert.equal(before.count, 1);
  assert.deepEqual(
    await active.sql
      .exec("PRAGMA table_info(carts)")
      .then((rows) => rows.filter((r) => r.name === "cashback_selection")),
    [],
  );
  const namespace = active.bindings.PROBE_SHOP.idFromName(shopId).toString();
  const original = await preserved(active, false);
  seeded.stub[Symbol.dispose]?.();
  pass("old exact Worker reads and writes its existing cart before migration");

  active = await start(next);
  await page(active.app, nextSha);
  const migrated = await cart(active.app);
  assert.equal(migrated.count, 1);
  assert.deepEqual(await preserved(active, false), original);
  assert.equal(
    (await active.sql.exec("PRAGMA table_info(carts)")).filter((r) => r.name === "cashback_selection").length,
    1,
  );
  const updated = await cart(active.app, {
    variantId: "isolation-sku",
    quantity: 2,
    expectedRevision: migrated.revision,
  });
  assert.equal(updated.count, 2);
  await active.sql.exec(
    "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES('local-fixture','RUB',2000)",
  );
  await active.sql.exec(
    "INSERT INTO cashback_events(customer,order_number,event_key,created_at,kind,amount_minor,reason) VALUES('local-fixture',2,'fixture-event',1,'fixture',2000,'fixture')",
  );
  await active.sql.exec("INSERT INTO cashback_orders(number,customer,state) VALUES(2,'local-fixture','fixture')");
  await active.sql.exec(
    "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) SELECT customer,created_at+1,status,payment_status,snapshot FROM orders WHERE number=1",
  );
  await active.sql.exec(
    "UPDATE carts SET cashback_selection=? WHERE customer='local-fixture'",
    JSON.stringify({
      selection: { mode: "earn", amountMinor: null, withoutDiscounts: false },
      accepted: "fixture",
    }),
  );
  const saved = await preserved(active);
  const schema = await active.sql.exec("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name");
  assert.equal(saved.orders.length, 2);
  pass("candidate exact Worker applies 0039 and writes cart on the same persisted storage");

  active = await start(old);
  await page(active.app, oldSha);
  const rolled = await cart(active.app);
  assert.equal(rolled.count, 2);
  const written = await cart(active.app, {
    variantId: "isolation-sku",
    quantity: 3,
    expectedRevision: rolled.revision,
  });
  assert.equal(written.count, 3);
  assert.equal(active.bindings.PROBE_SHOP.idFromName(shopId).toString(), namespace);
  assert.deepEqual(await preserved(active), saved);
  assert.deepEqual(await active.sql.exec("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name"), schema);
  pass(
    "rollback to exact old Worker reads new cart and writes it without resetting schema, orders, cashback ledger, session, rights, settings or media",
  );
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
} finally {
  await mf?.dispose();
  fs.rmSync(base, { recursive: true, force: true });
}
