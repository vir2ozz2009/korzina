// Local acceptance drill for the fixed B/C pair. All outbound requests are intercepted.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createCipheriv, createHash, createHmac } from "node:crypto";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Miniflare } from "miniflare";
import { createFixture } from "./release-isolation-fixture.mjs";

const [stableDir, demoBeforeDir, demoAfterDir, sourceDir, reportFile, control] = process.argv.slice(2);
assert.ok(
  stableDir &&
    demoBeforeDir &&
    demoAfterDir &&
    sourceDir &&
    reportFile &&
    (!control || control === "--shared-shop-control"),
  "Usage: node scripts/release-isolation-drill.mjs <stable B artifact> <demo B artifact> <demo C artifact> <source B checkout> <report.json> [--shared-shop-control]",
);
const base = fs.mkdtempSync(path.join(tmpdir(), "korzina-isolation-"));
const folders = { "stable-b": stableDir, "demo-b": demoBeforeDir, "demo-c": demoAfterDir };
const outbound = [];
const telegram = [];
let mf;
const key = "ab".repeat(32);
const shopId = "release-isolation";
const slug = "release-isolation";
const shaB = "508f43bf178cd9cd7bfd223d4b000b83f1a8ef91";
const shaC = "c783de27e380929552241ef4ced2d73336d2770b";
const report = { builds: { stable: shaB, demoBefore: shaB, demoAfter: shaC }, checks: [] };
const ok = (name) => {
  report.checks.push(name);
  console.log("PASS", name);
};
const { worker, seed } = createFixture({
  folders,
  sourceDir,
  control,
  shopId,
  slug,
  outbound,
  telegram,
  runtime: () => mf,
});
async function page(w, url, sha) {
  const r = await w.fetch(url);
  assert.equal(r.status, 200, url);
  assert.match(await r.text(), new RegExp(`name="build-revision" content="${sha}"`));
}
async function data(w) {
  const r = await w.fetch(`https://${slug}.korzina.app/api/catalog/products/isolation-product`);
  assert.equal(r.status, 200, await r.clone().text());
  return r.json();
}
function snapshotHash(snapshot) {
  return createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
}
try {
  assert.equal(execFileSync("git", ["-C", sourceDir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim(), shaB);
  let workers = [worker("stable-b"), worker("demo-b")];
  const runtime = {
    unsafeInspectDurableObjects: true,
    unsafeTriggerHandlers: true,
    telemetry: { enabled: false },
    resourcePersistencePath: fs.mkdtempSync(path.join(base, "storage-")),
  };
  mf = new Miniflare({ ...runtime, workers });
  await mf.ready;
  let stable = await mf.getBindings("korzina-stable");
  let demo = await mf.getBindings("korzina-demo");
  const stableState = await seed(stable, "Stable B");
  const demoState = await seed(demo, "Demo B");
  let stableWorker = await mf.getWorker("korzina-stable");
  let demoWorker = await mf.getWorker("korzina-demo");
  await page(stableWorker, "https://console.korzina.app/admin", shaB);
  await page(demoWorker, `https://demo.korzina.app/?shop=${slug}`, shaB);
  const before = {
    shop: await stable.PLATFORM.prepare("SELECT id,name,status FROM shops WHERE id=?").bind(shopId).first(),
    id: stable.PROBE_SHOP.idFromName(shopId).toString(),
    snapshot: snapshotHash(await stableState.stub.backupSnapshot()),
    product: await data(stableWorker),
  };
  before.snapshot = snapshotHash(await stableState.stub.backupSnapshot());
  assert.equal(before.product.name, "Stable B bread");
  ok("baseline UI/API use B with independent stable Shop data");
  stableState.stub[Symbol.dispose]?.();
  demoState.stub[Symbol.dispose]?.();
  workers = [worker("stable-b"), worker("demo-c")];
  await mf.setOptions({ ...runtime, workers });
  stable = await mf.getBindings("korzina-stable");
  demo = await mf.getBindings("korzina-demo");
  stableWorker = await mf.getWorker("korzina-stable");
  demoWorker = await mf.getWorker("korzina-demo");
  const changedDemo = await mf.unsafeGetDurableObjectStorage("korzina-demo", "Shop", { name: shopId });
  await changedDemo.exec("UPDATE products SET name='Demo C bread' WHERE id='isolation-product'");
  await changedDemo.exec("UPDATE variants SET stock=2,price_minor=25000 WHERE id='isolation-sku'");
  await demo.PLATFORM.prepare("UPDATE shops SET name='Demo C' WHERE id=?").bind(shopId).run();
  await page(demoWorker, `https://demo.korzina.app/?shop=${slug}`, shaC);
  await page(stableWorker, "https://console.korzina.app/admin", shaB);
  await page(stableWorker, `https://${slug}.korzina.app/`, shaB);
  const stableStub = stable.PROBE_SHOP.get(stable.PROBE_SHOP.idFromName(shopId));
  assert.equal(stable.PROBE_SHOP.idFromName(shopId).toString(), before.id);
  const afterSnapshot = await stableStub.backupSnapshot();
  assert.equal(snapshotHash(afterSnapshot), before.snapshot, "Stable Shop snapshot changed after Demo update");
  assert.deepEqual(await data(stableWorker), before.product);
  assert.deepEqual(
    await stable.PLATFORM.prepare("SELECT id,name,status FROM shops WHERE id=?").bind(shopId).first(),
    before.shop,
  );
  const changed = await demoWorker.fetch(
    `https://demo.korzina.app/api/catalog/products/isolation-product?shop=${slug}`,
  );
  assert.equal(changed.status, 200);
  assert.equal((await changed.json()).name, "Demo C bread");
  ok("Demo B -> C and Demo data/schema namespace remain independent of stable B UI/API/Shop snapshot");
  const create = await stableWorker.fetch("https://console.korzina.app/api/platform/admin/shops", {
    method: "POST",
    headers: {
      Cookie: `korzina_admin=${"a".repeat(64)}`,
      "Content-Type": "application/json",
      "Idempotency-Key": "local-isolation-create",
    },
    body: JSON.stringify({ name: "Local isolated draft", slug: "release-created-under-c", country: "RU" }),
  });
  assert.equal(create.status, 201, await create.clone().text());
  const created = await create.json();
  assert.ok(created.id);
  await page(stableWorker, "https://release-created-under-c.korzina.app/", shaB);
  const health = await stableWorker.fetch("https://release-created-under-c.korzina.app/api/platform/address-health");
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { id: created.id, environment: "production" });
  assert.equal(await demo.PLATFORM.prepare("SELECT id FROM shops WHERE id=?").bind(created.id).first(), null);
  ok("new shop created through actual stable admin API while Demo C runs is stable B with its own ID");
  const stableSQL = await mf.unsafeGetDurableObjectStorage("korzina-stable", "Shop", { name: shopId });
  const schemaBefore = (await stableStub.backupSnapshot()).schema;
  await stableSQL.exec("INSERT INTO settings(key,value) VALUES('isolation-sentinel','stable-only')");
  await stableSQL.exec(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES('isolation-expired','local-fixture','guest',?)",
    Date.now() - 1000,
  );
  await changedDemo.exec(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES('isolation-expired','local-fixture','guest',?)",
    Date.now() - 1000,
  );
  await stableStub.drillArmAlarm();
  const alarmDeadline = Date.now() + 5000;
  while (
    (await stableSQL.exec("SELECT token_hash FROM sessions WHERE token_hash='isolation-expired'")).length &&
    Date.now() < alarmDeadline
  )
    await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(await stableSQL.exec("SELECT token_hash FROM sessions WHERE token_hash='isolation-expired'"), []);
  assert.equal(
    (await changedDemo.exec("SELECT token_hash FROM sessions WHERE token_hash='isolation-expired'")).length,
    1,
  );
  assert.deepEqual(await stableSQL.exec("SELECT status,payment_status FROM orders"), [
    { status: "placed", payment_status: "unpaid" },
  ]);
  assert.deepEqual(await changedDemo.exec("SELECT value FROM settings WHERE key='isolation-sentinel'"), []);
  assert.equal((await stableStub.backupSnapshot()).schema, schemaBefore);
  ok("actual stable Shop.alarm runs against stable storage without touching Demo or schema");
  const scheduled = await mf.dispatchFetch(
    `http://localhost/cdn-cgi/local/scheduled?cron=0%201%20*%20*%20*&time=${Date.now()}`,
  );
  assert.equal(scheduled.status, 200, await scheduled.clone().text());
  const reports = await stable.BACKUPS.list({ prefix: "korzina-prod/v1/reports/" });
  assert.equal(reports.objects.length, 1);
  const restore = await (await stable.BACKUPS.get(reports.objects[0].key)).json();
  assert.equal(restore.ok, true);
  assert.equal(restore.shops, 2);
  assert.equal((await demo.BACKUPS.list()).objects.length, 0);
  ok("stable scheduled handler writes completed backup + verified restore to local stable R2 only");
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), Buffer.alloc(12, 7));
  cipher.setAAD(Buffer.from(shopId));
  const ciphertext = Buffer.concat([
    cipher.update("90099:synthetic-isolation-fixture", "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  await stable.PLATFORM.prepare("INSERT INTO shop_bots(shop_id,telegram_id,username,token) VALUES(?,?,?,?)")
    .bind(
      shopId,
      "90099",
      "LocalFixtureBot",
      `v1.${Buffer.alloc(12, 7).toString("hex")}.${ciphertext.toString("base64")}`,
    )
    .run();
  const secret = createHmac("sha256", Buffer.from(key, "utf8"))
    .update(`korzina:store-webhook:v1:${shopId}:90099`)
    .digest("hex");
  const event = {
    message: { text: "/start", chat: { id: 90011, type: "private" }, from: { id: 90011, first_name: "Fixture" } },
  };
  const webhook = await stableWorker.fetch(`https://console.korzina.app/api/platform/shop-telegram/${shopId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": secret },
    body: JSON.stringify(event),
  });
  assert.equal(webhook.status, 200, await webhook.clone().text());
  assert.equal(telegram.length, 1);
  assert.equal(telegram[0].worker, "korzina-stable");
  const buttons = telegram[0].body.reply_markup.inline_keyboard.flat();
  assert.equal(buttons.length, 2);
  for (const b of buttons) {
    const u = new URL(b.web_app.url);
    assert.equal(u.origin, "https://console.korzina.app");
    assert.equal(u.pathname, `/api/platform/storefront/${shopId}`);
  }
  const wrong = await demoWorker.fetch(`https://demo.korzina.app/api/platform/shop-telegram/${shopId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": secret },
    body: JSON.stringify(event),
  });
  assert.equal(wrong.status, 403);
  assert.equal(telegram.length, 1);
  ok("actual stable webhook uses stable D1 and origin/shop ID; Demo rejects the stable bot secret");
  report.snapshotHash = before.snapshot;
  report.localShopId = shopId;
  report.localCreatedShopId = created.id;
  report.restore = { ok: restore.ok, shops: restore.shops, media: restore.media };
  report.outboundIntercepted = outbound.length;
  report.networkRequestsSent = 0;
  report.completedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(path.resolve(reportFile)), { recursive: true });
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  console.log("RESULT", JSON.stringify(report));
} finally {
  await mf?.dispose();
  fs.rmSync(base, { recursive: true, force: true });
}
