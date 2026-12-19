import { createHash } from "node:crypto";

// Reviewed new tables with internal cascades and replacement of their release's
// orders index. Pin both files and the accepted application, never arbitrary DDL.
const digests: Record<string, string> = {
  "0061_seller_tables.sql": "fb74fa456c86b8e72b796b83985f88979e858c98e546a3c2a46a7871411ffb20",
  "0062_tables_export_budget.sql": "585463b77585ed20026224b85ef5f02ed0619131a54649210d5ec46a4077e1ca",
};
export function isAcceptedSellerTablesMigration(
  name: string,
  sql: string,
  context?: { kind: "shop" | "platform"; candidateSha: string },
): boolean {
  return (
    context?.kind === "shop" &&
    context.candidateSha === "abc431d6ef719460cddd3742c4166ad57be8770b" &&
    Object.hasOwn(digests, name) &&
    createHash("sha256").update(sql).digest("hex") === digests[name]
  );
}
