import type { exports as workerExports } from "cloudflare:workers";
import { ApiError } from "../../src/shared/errors";
import { newToken, tokenHash } from "../auth/tokens";
import { digest } from "../middleware/idempotency";
import { allObjects, backupRoot, type MediaEntry } from "./media";
import { applyShopPlatform, liveShopPlatform, shopPlatform, stageShopPlatform } from "./recovery-platform";
import { canonicalSnapshot, recoveredSnapshot, recoveryDataDigest, snapshotDigest } from "./recovery-snapshot";
import { createBackup, load, type Run } from "./service";
import { type Snapshot, snapshotPlatform } from "./snapshot";

type Namespaces = Pick<typeof workerExports, "Shop" | "RestoreShop">;
type Prepared = {
  id: string;
  shop: string;
  run: string;
  actor: string;
  confirmationHash: string;
  expires: number;
  live: string;
  sourceHash: string;
  catalogVersion: number;
  platform: Snapshot;
  media: string;
  safety?: string;
  started?: boolean;
  result?: { ok: true; id: string; safety: string };
};
const root = `${backupRoot}shop-recovery/`;
async function source(env: Env, shop: string, key: string) {
  if (!/^[a-zA-Z0-9-]{1,80}$/.test(shop) || !key.startsWith(`${backupRoot}runs/`))
    throw new Error("Invalid recovery source");
  const object = await env.BACKUPS.get(key);
  if (!object) throw new Error("Missing backup manifest");
  const run = await object.json<Run>();
  if (run.version !== 1 || !Array.isArray(run.shops) || run.shops.filter((s) => s.id === shop).length !== 1)
    throw new Error("Shop missing from backup");
  const entry = run.shops.find((s) => s.id === shop);
  if (!entry) throw new Error("Shop missing from backup");
  const snapshot = await load(env.BACKUPS, entry.key);
  const identity = snapshot.tables.find((t) => t.name === "settings");
  const row = identity?.rows.find((r) => r[identity.columns.indexOf("key")] === "shop_id");
  if (identity && row && row[identity.columns.indexOf("value")] !== shop)
    throw new Error("Backup belongs to another shop");
  return {
    snapshot,
    platform: shopPlatform(await load(env.BACKUPS, run.platform), shop),
    media: run.media.filter((e) => e.key.startsWith(`${shop}/`)),
  };
}
async function liveMedia(env: Env, shop: string) {
  const result = [];
  for (const [source, bucket] of [
    ["private", env.MEDIA],
    ["public", env.MEDIA_PUBLIC],
  ] as const)
    for (const o of await allObjects(bucket, `${shop}/`)) result.push([source, o.key, o.etag, o.size]);
  return JSON.stringify(result.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
}
async function copyMedia(env: Env, entries: MediaEntry[], shop: string, isolated: boolean) {
  for (const e of entries) {
    if (
      !e.key.startsWith(`${shop}/`) ||
      e.blob !== `${backupRoot}blobs/${e.source}/${encodeURIComponent(e.key)}/${e.etag}`
    )
      throw new Error("Wrong shop media prefix");
    const body = await env.BACKUPS.get(e.blob);
    if (!body || body.etag !== e.backupEtag || body.size !== e.size) throw new Error("Missing/corrupt backup media");
    const target = isolated ? env.RESTORE_MEDIA : e.source === "public" ? env.MEDIA_PUBLIC : env.MEDIA;
    const key = isolated ? `recovery/${shop}/${e.source}/${e.key}` : e.key;
    await target.put(key, body.body, { httpMetadata: e.httpMetadata, customMetadata: e.customMetadata });
    const copied = await target.head(key);
    if (!copied || copied.size !== e.size || copied.etag !== e.backupEtag)
      throw new Error("Shop media restore mismatch");
  }
}
export async function prepareShopRecovery(env: Env, ns: Namespaces, shop: string, run: string, actor: string) {
  const data = await source(env, shop, run);
  const live = await ns.Shop.get(ns.Shop.idFromName(shop)).backupSnapshot();
  if (live.schema !== data.snapshot.schema) throw new Error("Backup schema mismatch");
  const current = shopPlatform(await snapshotPlatform(env.PLATFORM), shop);
  if (current.schema !== data.platform.schema) throw new Error("Backup platform schema mismatch");
  const restored = await ns.RestoreShop.get(ns.RestoreShop.idFromName(`recovery:${shop}`)).restoreSnapshot(
    data.snapshot,
  );
  if (canonicalSnapshot(restored) !== canonicalSnapshot(data.snapshot)) throw new Error("Shop restore mismatch");
  const platform = await stageShopPlatform(env.RESTORE_PLATFORM, data.platform, shop);
  if (canonicalSnapshot(platform) !== canonicalSnapshot(data.platform))
    throw new Error("Shop platform restore mismatch");
  await copyMedia(env, data.media, shop, true);
  const catalog = live.tables.find((t) => t.name === "catalog_state");
  const savedCatalog = data.snapshot.tables.find((t) => t.name === "catalog_state");
  const version = (t: typeof catalog) => Number(t?.rows[0]?.[t.columns.indexOf("version")] ?? 0);
  const id = crypto.randomUUID(),
    confirmation = newToken();
  const prepared: Prepared = {
    id,
    shop,
    run,
    actor,
    confirmationHash: await tokenHash(confirmation),
    expires: Date.now() + 30 * 60_000,
    live: await snapshotDigest(live),
    sourceHash: await digest(JSON.stringify(data)),
    catalogVersion: Math.max(version(catalog), version(savedCatalog)) + 1,
    platform: current,
    media: await liveMedia(env, shop),
  };
  await env.BACKUPS.put(`${root}${id}.json`, JSON.stringify(prepared));
  return {
    id,
    confirmation,
    shop,
    run,
    expiresAt: prepared.expires,
    media: data.media.length,
    dataHash: await recoveryDataDigest(data.snapshot),
    platformHash: await snapshotDigest(liveShopPlatform(data.platform, current)),
  };
}
export async function applyShopRecovery(
  env: Env,
  ns: Namespaces,
  shop: string,
  id: string,
  confirmation: string,
  actor: string,
) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new ApiError("VALIDATION", "Неверное восстановление");
  const object = await env.BACKUPS.get(`${root}${id}.json`);
  const operation = await object?.json<Prepared>();
  if (
    !operation ||
    operation.shop !== shop ||
    operation.actor !== actor ||
    operation.confirmationHash !== (await tokenHash(confirmation))
  )
    throw new ApiError("FORBIDDEN", "Восстановление не подтверждено");
  const target = ns.Shop.get(ns.Shop.idFromName(shop));
  if (operation.result) {
    await target.finishShopRecovery(shop, id);
    return operation.result;
  }
  if (!operation.safety && operation.expires < Date.now() && !(await target.shopRecoveryStatus(shop, id)).active)
    throw new ApiError("VERSION_CONFLICT", "Проверка копии устарела");
  const data = await source(env, shop, operation.run);
  if ((await digest(JSON.stringify(data))) !== operation.sourceHash)
    throw new Error("Backup changed after verification");
  // A single shop is stopped across requests, alarms and restarts; all other shops continue serving.
  await target.beginShopRecovery(shop, id, operation.live);
  if (!operation.started) {
    try {
      if ((await liveMedia(env, shop)) !== operation.media)
        throw new ApiError("VERSION_CONFLICT", "Медиа магазина изменились после проверки");
      if (!operation.safety) {
        operation.safety = await createBackup(env, ns, new Date());
        await env.BACKUPS.put(`${root}${id}.json`, JSON.stringify(operation));
      }
      await applyShopPlatform(env.PLATFORM, data.platform, shop, operation.platform, id);
    } catch (error) {
      // The atomic registry batch failed before media/Shop mutation. The shop can keep serving.
      try {
        const committed =
          operation.safety &&
          (await env.PLATFORM.withSession("first-primary")
            .prepare("SELECT 1 FROM platform_settings WHERE key=?")
            .bind(`shop-recovery-applied:${id}`)
            .first());
        if (!committed) await target.cancelShopRecovery(shop, id);
      } catch {
        /* An unknown D1 commit outcome must remain closed until a retry. */
      }
      throw error;
    }
    operation.started = true;
    await env.BACKUPS.put(`${root}${id}.json`, JSON.stringify(operation));
  }
  await copyMedia(env, data.media, shop, false);
  await target.restoreLiveShop(shop, id, recoveredSnapshot(data.snapshot, operation.catalogVersion));
  if (!operation.safety) throw new Error("Missing recovery safety copy");
  operation.result = { ok: true, id, safety: operation.safety };
  await env.BACKUPS.put(`${root}${id}.json`, JSON.stringify(operation));
  await target.finishShopRecovery(shop, id);
  return operation.result;
}
