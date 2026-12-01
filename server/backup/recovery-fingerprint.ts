import type { exports as workerExports } from "cloudflare:workers";
import { digest } from "../middleware/idempotency";
import { allObjects } from "./media";
import { shopPlatform } from "./recovery-platform";
import { recoveredSnapshot, snapshotDigest } from "./recovery-snapshot";
import { snapshotPlatform } from "./snapshot";

export async function recoveryFingerprint(env: Env, ns: Pick<typeof workerExports, "Shop">, shop: string) {
  const snapshot = await ns.Shop.get(ns.Shop.idFromName(shop)).backupSnapshot();
  const media = [];
  for (const [source, bucket] of [
    ["private", env.MEDIA],
    ["public", env.MEDIA_PUBLIC],
  ] as const)
    for (const object of await allObjects(bucket, `${shop}/`))
      media.push([source, object.key, object.etag, object.size]);
  return {
    shop,
    storage: await snapshotDigest(snapshot),
    data: await snapshotDigest(recoveredSnapshot(snapshot, 0)),
    platform: await snapshotDigest(shopPlatform(await snapshotPlatform(env.PLATFORM), shop)),
    media: await digest(JSON.stringify(media.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))))),
    mediaCount: media.length,
  };
}
