// Offline proof on a supplied private backup. Never reads/writes remote bindings.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { Miniflare } from "miniflare";
import { benchmarkHistory, hash, originalRows, platformRows, restorePlatform } from "./release-copy-checks.mjs";
import { createFixture } from "./release-isolation-fixture.mjs";

const [oldSource, nextSource, copyDir, reportFile] = process.argv.slice(2);
assert.ok(
  oldSource && nextSource && copyDir && reportFile,
  "Usage: <old checkout> <candidate checkout> <private backup dir> <report.json>",
);
const oldSha = "bed00f6b7a6ab5adb8b240820ae19a91aa7ea217";
const nextSha = "6f43fdfb6e6ff295949a348b40fe1c2b38e6a79d";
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
const manifest = JSON.parse(fs.readFileSync(path.join(copyDir, "manifest.json"), "utf8"));
function load(name, key) {
  const raw = fs.readFileSync(path.join(copyDir, `${name}.json`), "utf8").trim();
  const digest = createHash("sha256").update(raw).digest("hex");
  assert.ok(key.endsWith(`/${digest}.json`), "Private backup checksum mismatch");
  const data = JSON.parse(raw);
  for (const table of data.tables)
    table.rows = table.rows.map((row) => (typeof row === "string" ? JSON.parse(row) : row));
  return data;
}
const platform = load("platform", manifest.platform);
const shops = manifest.shops.map((shop, i) => ({ ...shop, snapshot: load(`shop-${i}`, shop.key) }));
const registry = platform.tables.find((t) => t.name === "shops");
assert.equal(registry.rows.length, shops.length, "Backup must cover every registered shop");
const orderCount = (shop) => shop.snapshot.tables.find((t) => t.name === "orders").rows.length;
shops.sort((a, b) => orderCount(b) - orderCount(a));
const largest = shops[0];
const shopId = largest.id;
const registryRow = registry.rows.find((r) => r[registry.columns.indexOf("id")] === shopId);
const slug = registryRow[registry.columns.indexOf("slug")];
const origin = `https://${slug}.korzina.app`;
const base = fs.mkdtempSync(path.join(tmpdir(), "favorite-rollback-"));
const report = {
  oldSha,
  nextSha,
  backupTime: manifest.time,
  registeredShops: shops.length,
  largestByOrders: {
    orders: orderCount(largest),
    buyerOrderEvents: largest.snapshot.tables.find((t) => t.name === "buyer_order_events").rows.length,
  },
  checks: [],
  outboundIntercepted: 0,
  networkRequestsSent: 0,
};
const pass = (name) => {
  report.checks.push(name);
  console.log("PASS", name);
};
let mf;
function fixture(root) {
  return createFixture({
    folders: { "stable-b": path.join(root, ".cloudflare/output/v1") },
    sourceDir: oldSource,
    shopId,
    slug,
    outbound: [],
    telegram: [],
    runtime: () => mf,
  });
}
async function start(root) {
  const worker = fixture(root).worker("stable-b");
  const entry = worker.config.manifest.modules["drill-entry.js"];
  // Private local probe only; production bundle and request handlers are unchanged.
  entry.contents = entry.contents.replace(
    "async drillArmAlarm()",
    `async fetch(request) {
    if(new URL(request.url).pathname!=="/__offline_restore") return super.fetch(request);
    const snapshot=await request.json();
    await this.ctx.storage.deleteAlarm();
    this.ctx.storage.transactionSync(() => {
      const triggers=this.ctx.storage.sql.exec("SELECT name,sql FROM sqlite_schema WHERE type='trigger'").toArray();
      for(const t of triggers) this.ctx.storage.sql.exec('DROP TRIGGER "'+t.name.replaceAll('"','""')+'"');
      this.ctx.storage.sql.exec('PRAGMA defer_foreign_keys=ON');
      for (const t of snapshot.tables) this.ctx.storage.sql.exec('DELETE FROM "'+t.name.replaceAll('"','""')+'"');
      for (const t of snapshot.tables.filter(t=>t.name!=='sqlite_sequence').concat(snapshot.tables.filter(t=>t.name==='sqlite_sequence'))) {
        const q=s=>'"'+s.replaceAll('"','""')+'"';
        if(t.name==='sqlite_sequence') this.ctx.storage.sql.exec('DELETE FROM sqlite_sequence');
        for(const row of t.rows) this.ctx.storage.sql.exec('INSERT INTO '+q(t.name)+' ('+t.columns.map(q).join(',')+') VALUES ('+row.map(()=>'?').join(',')+')', ...row.map(v=>typeof v==='object'&&v!==null?new Uint8Array(v.bytes).buffer:v));
      }
      for(const t of triggers) this.ctx.storage.sql.exec(t.sql);
    });
    return new Response("restored");
  } async drillArmAlarm()`,
  );
  worker.dev.outboundService.handler = async () => {
    report.outboundIntercepted++;
    throw new Error("Outbound network forbidden in offline proof");
  };
  const options = {
    unsafeInspectDurableObjects: true,
    telemetry: { enabled: false },
    resourcePersistencePath: base,
    workers: [worker],
  };
  if (mf) await mf.setOptions(options);
  else mf = new Miniflare(options);
  await mf.ready;
  const bindings = await mf.getBindings("korzina-stable");
  return {
    app: await mf.getWorker("korzina-stable"),
    bindings,
    stub: bindings.PROBE_SHOP.get(bindings.PROBE_SHOP.idFromName(shopId)),
    sql: await mf.unsafeGetDurableObjectStorage("korzina-stable", "Shop", { name: shopId }),
  };
}
async function page(active, sha) {
  const r = await active.app.fetch(`${origin}/`);
  assert.equal(r.status, 200);
  assert.ok((await r.text()).includes(`name="build-revision" content="${sha}"`));
  const api = await active.app.fetch(`${origin}/api/shop`);
  assert.equal(api.status, 200);
  assert.equal((await api.json()).id, shopId);
}
try {
  report.largestByOrders.historySqlMs = benchmarkHistory(largest.snapshot, nextSource);
  let active = await start(oldSource);
  await restorePlatform(active.bindings.PLATFORM, platform);
  await active.stub.backupSnapshot();
  assert.equal(
    (
      await active.stub.fetch(
        new Request("https://offline.invalid/__offline_restore", {
          method: "POST",
          body: JSON.stringify(largest.snapshot),
        }),
      )
    ).status,
    200,
  );
  await originalRows(active, largest.snapshot);
  await platformRows(active, platform);
  await page(active, oldSha);
  const namespace = active.bindings.PROBE_SHOP.idFromName(shopId).toString();
  pass("exact current Prod Worker serves the checksum-verified private backup");
  // Platform migrations use the exact candidate SQL, just as release-live does.
  const platformSql = fs.readFileSync(
    path.join(nextSource, "server/platform/migrations/0014_favorite_product_reset.sql"),
    "utf8",
  );
  await active.bindings.PLATFORM.batch(
    platformSql
      .split("--> statement-breakpoint")
      .filter((s) => s.trim())
      .map((s) => active.bindings.PLATFORM.prepare(s)),
  );
  active = await start(nextSource);
  const started = performance.now();
  await active.stub.backupSnapshot();
  report.largestByOrders.shopInitializationAndHistoryMs = Math.round((performance.now() - started) * 100) / 100;
  await originalRows(active, largest.snapshot);
  await platformRows(active, platform);
  await page(active, nextSha);
  report.largestByOrders.projectedPurchases = (
    await active.sql.exec("SELECT COUNT(*) AS count FROM favorite_product_purchases")
  )[0].count;
  pass("candidate applies unchanged 0040–0042 and platform 0014; every old business row/column is unchanged");
  // A new record written after promotion must survive code-only rollback too.
  await active.sql.exec("INSERT INTO favorite_product_choices(customer,revision,state) VALUES('offline-proof',1,'{}')");
  const choice = await active.sql.exec("SELECT * FROM favorite_product_choices ORDER BY customer");
  const schema = await active.sql.exec("SELECT name,sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name");
  active = await start(oldSource);
  await active.stub.backupSnapshot();
  await originalRows(active, largest.snapshot);
  await platformRows(active, platform);
  await page(active, oldSha);
  assert.equal(active.bindings.PROBE_SHOP.idFromName(shopId).toString(), namespace);
  assert.equal(hash(await active.sql.exec("SELECT * FROM favorite_product_choices ORDER BY customer")), hash(choice));
  assert.equal(
    hash(await active.sql.exec("SELECT name,sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name")),
    hash(schema),
  );
  // Named old writes on the migrated schema, using a new local guest/cart only.
  const token = "b".repeat(64);
  await active.sql.exec(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES(?,?,'guest',?)",
    createHash("sha256").update(token).digest("hex"),
    "offline-proof",
    Date.now() + 3600000,
  );
  const variant = (await active.sql.exec("SELECT id FROM variants WHERE stock>0 LIMIT 1"))[0];
  assert.ok(variant, "Copy needs a variant for the old cart write");
  const headers = { Cookie: `korzina_customer_${shopId}=${token}` };
  const empty = await active.app.fetch(`${origin}/api/cart`, { headers });
  assert.equal(empty.status, 200);
  const cart = await empty.json();
  const written = await active.app.fetch(`${origin}/api/cart`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json", "Idempotency-Key": randomUUID() },
    body: JSON.stringify({ variantId: variant.id, quantity: 1, expectedRevision: cart.revision }),
  });
  assert.equal(written.status, 200, "Old Worker must write a cart after rollback");
  assert.equal((await written.json()).count, 1);
  pass("old exact Worker reads and writes after rollback; old rows, new state, schema and DO identity survive");
  assert.equal(report.networkRequestsSent, 0);
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
} finally {
  await mf?.dispose();
  fs.rmSync(base, { recursive: true, force: true });
}
