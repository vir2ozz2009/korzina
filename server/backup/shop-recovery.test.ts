import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { buy, customer, getQuote, setupCheckout } from "../modules/checkout/testing";
import { setupPlatform } from "../testing/platform";
import { recoveryFingerprint } from "./recovery-fingerprint";
import { createBackup } from "./service";
import { applyShopRecovery, prepareShopRecovery } from "./shop-recovery";

beforeAll(setupPlatform);
const id = "korzina-demo-lavka";
const other = "korzina-demo-test2";
const shop = () => exports.Shop.get(exports.Shop.idFromName(id));
const readOther = () => exports.Shop.get(exports.Shop.idFromName(other)).backupSnapshot();

it("PF-B: preparation is isolated; confirmation restores only one shop, rights and media; retry is safe", async () => {
  await setupCheckout();
  const cookie = await customer("sku-01");
  const quote = await getQuote(cookie);
  expect((await buy("checkout", { quoteRevision: quote.quoteRevision, payment: "cash" }, cookie)).status).toBe(201);
  await env.PLATFORM.batch([
    env.PLATFORM.prepare("INSERT INTO accounts(id,email) VALUES('recovery-owner','recovery@example.test')"),
    env.PLATFORM.prepare("INSERT INTO memberships(shop_id,account_id,role) VALUES(?,'recovery-owner','owner')").bind(
      id,
    ),
    env.PLATFORM.prepare("INSERT INTO memberships(shop_id,account_id,role) VALUES(?,'recovery-owner','manager')").bind(
      other,
    ),
  ]);
  await env.MEDIA_PUBLIC.put(`${id}/pf/photo`, "copy-photo", { httpMetadata: { contentType: "image/webp" } });
  await env.MEDIA_PUBLIC.put(`${other}/pf/photo`, "other-photo");
  const key = await createBackup(env, exports, new Date());
  const before = await shop().backupSnapshot();
  await runInDurableObject(shop(), async (_, ctx) => {
    ctx.storage.sql.exec("UPDATE products SET name='Changed after backup'");
    ctx.storage.sql.exec(
      "INSERT INTO idempotency(scope,key,fingerprint,response,created_at) VALUES('review','after-copy','hash','{}',?)",
      Date.now(),
    );
    ctx.storage.sql.exec("UPDATE sqlite_sequence SET seq=seq+3 WHERE name='orders'");
  });
  await env.PLATFORM.prepare("UPDATE memberships SET role='viewer' WHERE shop_id=?").bind(id).run();
  await env.MEDIA_PUBLIC.put(`${id}/pf/photo`, "changed-photo");
  const otherBefore = await readOther();
  const unchanged = await env.PLATFORM.prepare("SELECT role FROM memberships WHERE shop_id=?").bind(other).first();
  const prepared = await prepareShopRecovery(env, exports, id, key, "test-admin");
  expect((await shop().backupSnapshot()).tables.find((t) => t.name === "products")?.rows).not.toEqual(
    before.tables.find((t) => t.name === "products")?.rows,
  );
  expect(await (await env.RESTORE_MEDIA.get(`recovery/${id}/public/${id}/pf/photo`))?.text()).toBe("copy-photo");
  await expect(applyShopRecovery(env, exports, id, prepared.id, "wrong", "test-admin")).rejects.toThrow();
  const result = await applyShopRecovery(env, exports, id, prepared.id, prepared.confirmation, "test-admin");
  expect(result.ok).toBe(true);
  const fingerprint = await recoveryFingerprint(env, exports, id);
  expect(fingerprint.data).toBe(prepared.dataHash);
  expect(fingerprint.platform).toBe(prepared.platformHash);
  const after = await shop().backupSnapshot();
  expect(after.tables.find((t) => t.name === "orders")?.rows).toEqual(
    before.tables.find((t) => t.name === "orders")?.rows,
  );
  expect(after.tables.find((t) => t.name === "order_notification_outbox")?.rows).toEqual([]);
  const catalog = after.tables.find((t) => t.name === "catalog_state");
  const savedCatalog = before.tables.find((t) => t.name === "catalog_state");
  expect(Number(catalog?.rows[0]?.[catalog.columns.indexOf("version")])).toBeGreaterThan(
    Number(savedCatalog?.rows[0]?.[savedCatalog.columns.indexOf("version")]),
  );
  expect((await shop().backupSnapshot()).tables.find((t) => t.name === "products")?.rows).toEqual(
    before.tables.find((t) => t.name === "products")?.rows,
  );
  expect(
    await env.PLATFORM.prepare("SELECT role FROM memberships WHERE shop_id=?").bind(id).first<string>("role"),
  ).toBe("owner");
  expect(await (await env.MEDIA_PUBLIC.get(`${id}/pf/photo`))?.text()).toBe("copy-photo");
  expect(await readOther()).toEqual(otherBefore);
  expect(await env.PLATFORM.prepare("SELECT role FROM memberships WHERE shop_id=?").bind(other).first()).toEqual(
    unchanged,
  );
  expect(await (await env.MEDIA_PUBLIC.get(`${other}/pf/photo`))?.text()).toBe("other-photo");
  expect(await applyShopRecovery(env, exports, id, prepared.id, prepared.confirmation, "test-admin")).toEqual(result);
});

it("PF-B: a changed live shop invalidates the prepared confirmation before any overwrite", async () => {
  const key = await createBackup(env, exports, new Date());
  const prepared = await prepareShopRecovery(env, exports, id, key, "test-admin");
  await runInDurableObject(shop(), async (_, ctx) => {
    ctx.storage.sql.exec("UPDATE products SET name='Concurrent change'");
  });
  const changed = await shop().backupSnapshot();
  await expect(applyShopRecovery(env, exports, id, prepared.id, prepared.confirmation, "test-admin")).rejects.toThrow();
  expect(await shop().backupSnapshot()).toEqual(changed);
});

it("PF-B: concurrent registry edits abort without media overwrite or leaving the shop unavailable", async () => {
  const key = await createBackup(env, exports, new Date());
  const prepared = await prepareShopRecovery(env, exports, id, key, "test-admin");
  await env.PLATFORM.prepare("UPDATE shops SET name='Concurrent registry edit' WHERE id=?").bind(id).run();
  const photo = await (await env.MEDIA_PUBLIC.get(`${id}/pf/photo`))?.text();
  await expect(applyShopRecovery(env, exports, id, prepared.id, prepared.confirmation, "test-admin")).rejects.toThrow();
  expect(await env.PLATFORM.prepare("SELECT name FROM shops WHERE id=?").bind(id).first<string>("name")).toBe(
    "Concurrent registry edit",
  );
  expect(await (await env.MEDIA_PUBLIC.get(`${id}/pf/photo`))?.text()).toBe(photo);
  const request = new Request("https://internal/api/shop");
  expect((await shop().fetch(request)).status).not.toBe(503);
});

it("PF-B: corrupt snapshot cannot be prepared and unknown shop is never substituted", async () => {
  const key = await createBackup(env, exports, new Date());
  await expect(prepareShopRecovery(env, exports, "missing-shop", key, "test-admin")).rejects.toThrow();
  const run = await (await env.BACKUPS.get(key))?.json<{ shops: { id: string; key: string }[] }>();
  const entry = run?.shops.find((s) => s.id === id);
  if (!entry) throw new Error("Missing fixture backup");
  await env.BACKUPS.put(entry.key, "corrupt");
  await expect(prepareShopRecovery(env, exports, id, key, "test-admin")).rejects.toThrow("checksum");
});
