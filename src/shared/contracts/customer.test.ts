import { describe, expect, it } from "vitest";
import { customerRef, customerSummary } from "./customer";

describe("customer contracts", () => {
  it("accepts a customer reference scoped by the server", () => {
    expect(
      customerRef.parse({
        id: "customer-1",
        displayName: "Покупатель",
        phone: null,
        confirmed: false,
        lastOrderAt: "2026-11-29T10:00:00Z",
        revision: "r1",
      }).confirmed,
    ).toBe(false);
  });

  it("supports counts without money and rejects invalid money", () => {
    const counts = {
      revision: "r1",
      totalOrders: 2,
      inProgress: 1,
      completed: 1,
      lastCompletedAt: null,
      historyComplete: true,
    };
    expect(customerSummary.parse(counts)).toEqual(counts);
    expect(
      customerSummary.safeParse({ ...counts, money: { purchasesMinor: -1, averageMinor: null, currency: "VND" } })
        .success,
    ).toBe(false);
  });
});
