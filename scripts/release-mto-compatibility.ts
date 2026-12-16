import { createHash } from "node:crypto";

// Reviewed additive MTO schema and retained triggers, with old-Worker rollback
// evidence. This exception never authorizes other candidates or arbitrary SQL.
export function isAcceptedMtoMigration(
  name: string,
  sql: string,
  context?: { kind: "shop" | "platform"; candidateSha: string },
): boolean {
  return (
    context?.kind === "shop" &&
    context.candidateSha === "a98d8a95dd5628ec70dadd3b9613667738b5e13a" &&
    name === "0059_made_to_order.sql" &&
    createHash("sha256").update(sql).digest("hex") ===
      "63d98850ce11ff9eb0c907180602a4f904e576ff1db5dff73de519d1405db675"
  );
}
