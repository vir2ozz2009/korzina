import { expect, it } from "vitest";
import { recoverLiveSnapshot } from "./recovery-snapshot";
import type { Snapshot } from "./snapshot";

it("PF-B: recovery preserves current command receipts, revoked sessions and monotonic order numbers", () => {
  const saved: Snapshot = {
    version: 1,
    schema: "test",
    tables: [
      { name: "sessions", columns: ["token_hash", "subject"], rows: [["revoked", "old-buyer"]] },
      { name: "idempotency", columns: ["scope", "key", "response"], rows: [["money", "old", "saved"]] },
      { name: "sqlite_sequence", columns: ["name", "seq"], rows: [["orders", 4]] },
      {
        name: "receiving_seats",
        columns: ["method", "date", "slot", "booked"],
        rows: [["pickup", "2030-01-01", "10:00-11:00", 1]],
      },
      { name: "checkout_quotes", columns: ["id"], rows: [["outdated-quote"]] },
      { name: "order_notification_outbox", columns: ["event_key"], rows: [["already-sent"]] },
    ],
  };
  const live: Snapshot = {
    ...saved,
    tables: [
      { name: "sessions", columns: ["token_hash", "subject"], rows: [["current", "current-buyer"]] },
      { name: "idempotency", columns: ["scope", "key", "response"], rows: [["money", "after-copy", "completed"]] },
      { name: "sqlite_sequence", columns: ["name", "seq"], rows: [["orders", 9]] },
    ],
  };
  const restored = recoverLiveSnapshot(saved, live);
  expect(restored.tables.find((t) => t.name === "sessions")?.rows).toEqual([["current", "current-buyer"]]);
  expect(restored.tables.find((t) => t.name === "idempotency")?.rows).toEqual([["money", "after-copy", "completed"]]);
  expect(restored.tables.find((t) => t.name === "sqlite_sequence")?.rows).toEqual([["orders", 9]]);
  expect(restored.tables.find((t) => t.name === "receiving_seats")?.rows).toEqual([
    ["pickup", "2030-01-01", "10:00-11:00", 1],
  ]);
  expect(restored.tables.find((t) => t.name === "checkout_quotes")?.rows).toEqual([]);
  expect(restored.tables.find((t) => t.name === "order_notification_outbox")?.rows).toEqual([]);
});
