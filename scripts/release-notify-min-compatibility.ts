import { createHash } from "node:crypto";

// Only the accepted NOTIFY-MIN revision and reviewed migration bytes. Existing
// orders/receipts are excluded by the migration's two one-time cursors.
export function isAcceptedNotifyMinMigration(
  name: string,
  sql: string,
  context?: { kind: "shop" | "platform"; candidateSha: string },
): boolean {
  return (
    context?.kind === "shop" &&
    context.candidateSha === "110d2f2769504205dff9adf43c7538755a617e58" &&
    name === "0060_notify_min.sql" &&
    createHash("sha256").update(sql).digest("hex") ===
      "901125d73b089308ebce0e22dd04d96cc71e1edac905c3e3173bdce47ffb7264"
  );
}
