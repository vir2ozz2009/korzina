import { createHash } from "node:crypto";

// Reviewed R5 chat projection backfill and triggers. Never permit arbitrary DDL
// or data writes: the application SHA, namespace, filename and SQL are pinned.
export function isR5Migration(
  name: string,
  sql: string,
  context?: { kind: "shop" | "platform"; candidateSha: string },
): boolean {
  return (
    context?.kind === "shop" &&
    context.candidateSha === "95031ddeca08eb91d4e5071355f390cd2732ea51" &&
    name === "0058_r5_chat_read.sql" &&
    createHash("sha256").update(sql).digest("hex") ===
      "fea95845a0223494303dd7a25cf953b4a01fbd123b5b7f3cac469761f84690a2"
  );
}
