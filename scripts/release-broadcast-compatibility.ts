import { createHash } from "node:crypto";

// The broadcast FK schema is safe for old Workers only with photo retention.
// Authorize this reviewed pair, never arbitrary foreign keys or trigger DDL.
const digests: Record<string, string> = {
  "0055_telegram_broadcasts.sql": "05780ddd81ef88373579b63fd2955845de12875e37c0a2c8246bea62ea84046c",
  "0056_broadcast_photo_retention.sql": "3027a8a939dd8954760259115d903ac12141c57c83d3cb84f113763db2ccb531",
};

export function retainedBroadcastMigrations(files: Record<string, string>): boolean {
  return Object.entries(digests).every(
    ([name, digest]) =>
      typeof files[name] === "string" && createHash("sha256").update(files[name]).digest("hex") === digest,
  );
}
export const isBroadcastMigration = (name: string) => Object.hasOwn(digests, name);
