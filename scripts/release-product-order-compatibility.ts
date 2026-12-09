import { createHash } from "node:crypto";

// Reviewed one-time order backfill and old-Worker INSERT trigger for 16.5.
// Pin the accepted application and complete SQL; arbitrary data writes stay denied.
export function isAcceptedProductOrderMigration(
  name: string,
  sql: string,
  context?: { kind: "shop" | "platform"; candidateSha: string },
): boolean {
  return (
    context?.kind === "shop" &&
    context.candidateSha === "2e114dcc8078054ae8d3246ecee61f459f513f15" &&
    name === "0057_seller_product_order.sql" &&
    createHash("sha256").update(sql).digest("hex") ===
      "9ebf69899a0c631630d3b235461fc07cd3d4f1581e0b5feab65944766b88df0b"
  );
}
