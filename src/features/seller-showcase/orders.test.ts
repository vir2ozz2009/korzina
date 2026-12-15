import { afterEach, expect, it, vi } from "vitest";
import { orderList, packing, workday } from "./orders";
import { seed } from "./seed";

it("shows a small coherent set of dated, overdue, unpaid and refund cases across home/list/packing", () => {
  const now = Date.UTC(2026, 11, 15, 7);
  vi.spyOn(Date, "now").mockReturnValue(now);
  const value = { ...seed(now), format: 2, generation: crypto.randomUUID(), startedAt: now };
  const home = workday(value);
  expect(value.orders).toHaveLength(8);
  expect(home).toMatchObject({
    count: 4,
    debtMinor: 24000,
    totalMinor: 96000,
    actions: { accept: 1, overdue: 1, payment: 1 },
    refund: { count: 1, totalMinor: 24000, cashCount: 1 },
  });
  const list = (focus: "overdue" | "payment" | "debt") => orderList(value, { tab: "active", focus }).orders;
  expect(list("overdue").map((o) => o.number)).toEqual([105]);
  expect(list("payment")).toMatchObject([{ number: 106, debtMinor: 24000, receivingAt: "2026-12-15T20:00" }]);
  expect(list("debt").map((o) => o.number)).toEqual([106]);
  expect(orderList(value, { tab: "completed" }).orders).toMatchObject([
    { number: 104 },
    { number: 107, refundMinor: 24000 },
  ]);
  expect(orderList(value, { tab: "active", day: "2026-12-16" }).orders.map((o) => o.number)).toEqual([108]);
  expect(
    orderList(value, { tab: "completed", completedFrom: "2026-12-13", completedTo: "2026-12-13" }).orders.map(
      (o) => o.number,
    ),
  ).toEqual([104]);
  expect(packing(value)).toMatchObject({
    hasTimes: true,
    past: { count: 1, rows: [{ number: 105, day: "2026-12-14" }] },
    windows: [{ id: "12:00-14:00" }, { id: "18:00-20:00" }],
  });
});
afterEach(() => vi.restoreAllMocks());
