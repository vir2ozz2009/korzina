import { beforeAll, expect, it } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("ST-14/P-13: growing export, preview, outcome and history reads use their scoped indexes", async () => {
  for (const [sql, args, index] of [
    [
      "SELECT o.number FROM seller_order_index i INDEXED BY seller_orders_stage_time JOIN orders o ON o.number=i.number WHERE i.stage IN ('placed','accepted','ready','handed') AND o.created_at>=? AND o.created_at<? ORDER BY o.created_at,o.number LIMIT 50",
      [0, 9999999999999],
      "seller_orders_stage_time",
    ],
    [
      "SELECT number FROM orders WHERE status IN ('completed','cancelled') AND created_at>=? AND created_at<? AND (created_at,number)>(?,?) ORDER BY created_at,number LIMIT 50",
      [0, 9999999999999, 0, 0],
      "orders_export_period",
    ],
    ["SELECT id FROM table_previews WHERE actor=? AND command_key=?", ["actor", "key"], "table_preview_command"],
    ["SELECT id FROM table_bases WHERE expires_at<=?", [1], "table_base_expiry"],
    [
      "SELECT row FROM table_preview_rows WHERE preview=? ORDER BY row",
      ["preview"],
      "sqlite_autoindex_table_preview_rows",
    ],
    [
      "SELECT position FROM table_import_changes WHERE history=? AND position>? ORDER BY position LIMIT 51",
      ["history", -1],
      "sqlite_autoindex_table_import_changes",
    ],
  ] as const) {
    const plan = await catalogSql(`EXPLAIN QUERY PLAN ${sql}`, ...args);
    expect(plan.map((r) => String(r.detail)).join(" ")).toContain(index);
  }
});
