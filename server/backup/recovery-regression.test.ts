import { env, exports } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { setupPlatform } from "../testing/platform";
import { backupRoot } from "./media";
import { createBackup } from "./service";
import { applyShopRecovery, prepareShopRecovery } from "./shop-recovery";

beforeAll(setupPlatform);
const shop = "korzina-demo-test2";
it("PF-B review: registry versions advance and an external bot binding is retained", async () => {
  await env.PLATFORM.batch([
    env.PLATFORM.prepare("INSERT INTO accounts(id,email) VALUES('recovery-version-owner','version@example.test')"),
    env.PLATFORM.prepare(
      "INSERT INTO memberships(shop_id,account_id,role,version) VALUES(?,'recovery-version-owner','owner',2)",
    ).bind(shop),
    env.PLATFORM.prepare(
      "INSERT INTO shop_bots(shop_id,telegram_id,username,token) VALUES(?,'80111','old_shop_bot','old-encrypted')",
    ).bind(shop),
  ]);
  const key = await createBackup(env, exports, new Date());
  await env.PLATFORM.batch([
    env.PLATFORM.prepare("UPDATE shops SET version=7,bot_username='current_shop_bot' WHERE id=?").bind(shop),
    env.PLATFORM.prepare("UPDATE memberships SET version=9 WHERE shop_id=?").bind(shop),
    env.PLATFORM.prepare(
      "UPDATE shop_bots SET telegram_id='80112',username='current_shop_bot',token='current-encrypted' WHERE shop_id=?",
    ).bind(shop),
  ]);
  const p = await prepareShopRecovery(env, exports, shop, key, "review-admin");
  await applyShopRecovery(env, exports, shop, p.id, p.confirmation, "review-admin");
  expect(
    await env.PLATFORM.prepare("SELECT version FROM shops WHERE id=?").bind(shop).first<number>("version"),
  ).toBeGreaterThan(7);
  expect(
    await env.PLATFORM.prepare("SELECT version FROM memberships WHERE shop_id=?").bind(shop).first<number>("version"),
  ).toBeGreaterThan(9);
  expect(
    await env.PLATFORM.prepare("SELECT username FROM shop_bots WHERE shop_id=?").bind(shop).first<string>("username"),
  ).toBe("current_shop_bot");
  expect(
    await env.PLATFORM.prepare("SELECT bot_username FROM shops WHERE id=?").bind(shop).first<string>("bot_username"),
  ).toBe("current_shop_bot");
});
it("PF-B review: foreign media blob cannot be relabelled as a target-shop object", async () => {
  await env.MEDIA_PUBLIC.put("korzina-demo-lavka/review/photo", "foreign");
  const key = await createBackup(env, exports, new Date());
  const object = await env.BACKUPS.get(key);
  if (!object) throw new Error("Missing test backup");
  const run = await object.json<{ media: { key: string }[] }>();
  const entry = run.media.find((m) => m.key === "korzina-demo-lavka/review/photo");
  if (!entry) throw new Error("Missing test media");
  entry.key = `${shop}/review/photo`;
  await env.BACKUPS.put(key, JSON.stringify(run));
  await expect(prepareShopRecovery(env, exports, shop, key, "review-admin")).rejects.toThrow();
});
it("PF-B review: unknown D1 commit outcome stays locked and the same operation resumes", async () => {
  const key = await createBackup(env, exports, new Date());
  const p = await prepareShopRecovery(env, exports, shop, key, "review-admin");
  let batches = 0;
  const database = new Proxy(env.PLATFORM, {
    get(target, property) {
      if (property === "batch")
        return async (statements: D1PreparedStatement[]) => {
          const result = await target.batch(statements);
          if (++batches === 2) throw new Error("Simulated transport loss after commit");
          return result;
        };
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  await expect(
    applyShopRecovery({ ...env, PLATFORM: database }, exports, shop, p.id, p.confirmation, "review-admin"),
  ).rejects.toThrow();
  expect(await exports.Shop.get(exports.Shop.idFromName(shop)).shopRecoveryStatus(shop, p.id)).toEqual({
    active: true,
  });
  expect(await applyShopRecovery(env, exports, shop, p.id, p.confirmation, "review-admin")).toMatchObject({ ok: true });
});
it("PF-B review: a durable lock interrupted before safety creation remains resumable after expiry", async () => {
  const key = await createBackup(env, exports, new Date());
  const p = await prepareShopRecovery(env, exports, shop, key, "review-admin");
  const opKey = `${backupRoot}shop-recovery/${p.id}.json`;
  const object = await env.BACKUPS.get(opKey);
  if (!object) throw new Error("Missing operation");
  const op = await object.json<{ live: string; expires: number }>();
  await exports.Shop.get(exports.Shop.idFromName(shop)).beginShopRecovery(shop, p.id, op.live);
  op.expires = Date.now() - 1;
  await env.BACKUPS.put(opKey, JSON.stringify(op));
  expect(await applyShopRecovery(env, exports, shop, p.id, p.confirmation, "review-admin")).toMatchObject({ ok: true });
});
