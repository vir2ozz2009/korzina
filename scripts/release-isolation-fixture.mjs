// Local fixture loading/seeding for the fixed release acceptance drill.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export function createFixture({ folders, sourceDir, control, shopId, slug, outbound, telegram, runtime }) {
  function worker(folder) {
    const root = path.join(folders[folder], "workers/default");
    const c = JSON.parse(fs.readFileSync(path.join(root, "worker.config.json")));
    const stable = folder === "stable-b";
    assert.equal(c.name, stable ? "korzina-stable" : "korzina-demo");
    assert.equal(c.env.APP_ENV.value, stable ? "production" : "demo");
    assert.equal(c.env.LOCAL_E2E.value, "0");
    assert.deepEqual(
      c.triggers,
      stable
        ? [
            { type: "scheduled", schedule: "0 1 * * *" },
            { type: "scheduled", schedule: "15 3 * * *" },
          ]
        : [],
    );
    assert.equal(
      c.env.PLATFORM.id,
      stable ? "11111111-1111-4111-8111-111111111111" : "82d6fc73-a04e-4014-bdb5-191b27caf6a5",
    );
    assert.equal(
      c.env.RESTORE_PLATFORM.id,
      stable ? "22222222-2222-4222-8222-222222222222" : "41294749-81f0-428e-adf3-2a6ff215c73b",
    );
    for (const binding of Object.values(c.env)) {
      assert.notEqual(binding.dev?.remote, true, "Remote bindings are forbidden in the drill");
      if (binding.type === "r2") assert.ok(binding.name.startsWith(`korzina-${stable ? "stable" : "demo"}-`));
    }
    assert.equal(c.exports.Shop.storage, "sqlite");
    assert.equal(c.exports.RestoreShop.storage, "sqlite");
    const modules = {};
    for (const file of fs.readdirSync(path.join(root, "bundle"), { recursive: true }))
      if (file.endsWith(".js"))
        modules[file] = { type: "esm", contents: fs.readFileSync(path.join(root, "bundle", file), "utf8") };
    modules["drill-entry.js"] = {
      type: "esm",
      contents: `export {default,RestoreShop} from './${c.manifest.mainModule}'; import {Shop as RealShop} from './${c.manifest.mainModule}'; export class Shop extends RealShop { async drillArmAlarm(){await this.ctx.storage.setAlarm(Date.now());} }`,
    };
    c.manifest = { mainModule: "drill-entry.js", modules };
    c.assets = { ...c.assets, directory: path.join(root, "assets"), hasUserWorker: true };
    for (const [key, v] of Object.entries(c.env)) {
      if (v.type === "secret")
        c.env[key] = {
          type: "text",
          value:
            key === "ENCRYPTION_KEY"
              ? "ab".repeat(32)
              : key === "PLATFORM_ADMIN_TELEGRAM_IDS"
                ? "90011"
                : `local-release-fixture-${key}`,
        };
      if (v.type === "d1")
        v.id = folder.startsWith("stable")
          ? key === "PLATFORM"
            ? "11111111-1111-4111-8111-111111111111"
            : "22222222-2222-4222-8222-222222222222"
          : key === "PLATFORM"
            ? "33333333-3333-4333-8333-333333333333"
            : "44444444-4444-4444-8444-444444444444";
    }
    if (control && folder === "demo-c") c.exports.Shop.unsafeUniqueKey = "korzina-stable-Shop";
    c.env.PROBE_SHOP = { type: "durable-object", worker: c.name, exportName: "Shop" };
    return {
      config: c,
      dev: {
        outboundService: {
          type: "fetcher",
          handler: async (req) => {
            const u = new URL(req.url);
            outbound.push({ worker: c.name, host: u.host, method: req.method });
            if (u.host === "api.cloudflare.com" && req.method === "POST" && u.pathname.endsWith("/graphql"))
              return Response.json({
                data: {
                  viewer: {
                    accounts: [
                      {
                        workersInvocationsAdaptive: [{ sum: { requests: 0 } }],
                        durableObjectsSqlStorageGroups: [],
                        d1StorageAdaptiveGroups: [],
                        r2StorageAdaptiveGroups: [],
                      },
                    ],
                  },
                },
              });
            if (u.host === "api.cloudflare.com" && req.method === "GET")
              return Response.json({ success: true, result: [] });
            if (c.name === "korzina-stable" && u.host.endsWith(".korzina.app") && req.method === "GET")
              return (await runtime().getWorker(c.name)).fetch(req);
            if (u.host === "api.telegram.org" && req.method === "POST" && u.pathname.endsWith("/sendMessage")) {
              telegram.push({ worker: c.name, body: await req.json() });
              return Response.json({ ok: true, result: { message_id: 1 } });
            }
            throw new Error("blocked unexpected outbound");
          },
        },
      },
    };
  }
  async function migrate(db) {
    const dir = path.join(sourceDir, "server/platform/migrations");
    const statements = fs
      .readdirSync(dir)
      .filter((x) => x.endsWith(".sql"))
      .sort()
      .flatMap((f) => fs.readFileSync(path.join(dir, f), "utf8").split("--> statement-breakpoint"))
      .filter((x) => x.trim());
    await db.batch(statements.map((sql) => db.prepare(sql)));
  }
  async function seed(bindings, label) {
    const db = bindings.PLATFORM;
    await migrate(db);
    await db.batch([
      db
        .prepare(
          "INSERT INTO shops(id,slug,name,status,created_at,currency,time_zone) VALUES(?,?,?,'active',?,'RUB','Europe/Moscow')",
        )
        .bind(shopId, slug, label, Date.now()),
      db.prepare("INSERT INTO domains(host,shop_id) VALUES(?,?)").bind(`${slug}.korzina.app`, shopId),
      db.prepare("INSERT INTO accounts(id,telegram_id) VALUES('local-owner','90011')"),
      db.prepare("INSERT INTO memberships(shop_id,account_id,role) VALUES(?,'local-owner','owner')").bind(shopId),
      db.prepare("INSERT INTO platform_admins(account_id) VALUES('local-owner')"),
      db
        .prepare("INSERT INTO admin_sessions(token_hash,account_id,expires_at) VALUES(?,'local-owner',?)")
        .bind(createHash("sha256").update("a".repeat(64)).digest("hex"), Date.now() + 3600000),
    ]);
    const stub = bindings.PROBE_SHOP.get(bindings.PROBE_SHOP.idFromName(shopId));
    await stub.backupSnapshot();
    const sql = await runtime().unsafeGetDurableObjectStorage(
      label === "Stable B" ? "korzina-stable" : "korzina-demo",
      "Shop",
      {
        name: shopId,
      },
    );
    await sql.exec("INSERT INTO categories(id,name) VALUES('isolation-category','Local fixture')");
    await sql.exec(
      "INSERT INTO products(id,name,category_id,published) VALUES('isolation-product',?,'isolation-category',1)",
      `${label} bread`,
    );
    await sql.exec(
      "INSERT INTO variants(id,product_id,name,price_minor,stock) VALUES('isolation-sku','isolation-product','1',10000,9)",
    );
    await sql.exec(
      "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES('local-fixture',?,'placed','unpaid',?)",
      Date.now(),
      JSON.stringify({ currency: "RUB", items: [{ sku: "isolation-sku", quantity: 1 }], totalMinor: 10000 }),
    );
    return { sql, stub };
  }
  return { worker, seed };
}
