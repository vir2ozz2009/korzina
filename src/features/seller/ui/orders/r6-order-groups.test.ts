import { expect, it } from "vitest";
import type { SellerOrderSummary } from "../../../../shared/contracts/seller-order";
import { goodsCount } from "../../../../ui/goods-count";
import { activeOrderGroups } from "./r6-order-groups";

const row = (number: number, receivingAt: string): SellerOrderSummary => ({
  number,
  receivingAt,
  stage: "accepted",
  method: "pickup",
  revision: 1,
  createdAt: 0,
  name: null,
  paymentStatus: "confirmed",
  packed: 0,
  lines: 1,
});
it("Т-01/21: overdue uses the shop minute, all-day stays until midnight; missing time never falls back to creation", () => {
  const rows = [
    row(1, "2026-12-13T18:00"),
    row(2, "2026-12-14T12:00"),
    row(3, "2026-12-14T14:00"),
    row(4, "2026-12-14T23:59"),
    row(5, "2026-12-15T12:00"),
    row(6, ""),
  ];
  const groups = activeOrderGroups(rows, "Asia/Ho_Chi_Minh", Date.parse("2026-12-14T06:00:00Z"));
  expect([...groups].map(([day, orders]) => [day, orders.map((order) => order.number)])).toEqual([
    ["overdue", [1, 2]],
    ["2026-12-14", [3, 4]],
    ["2026-12-15", [5]],
    ["none", [6]],
  ]);
  const midnight = activeOrderGroups(rows, "Asia/Ho_Chi_Minh", Date.parse("2026-12-14T17:00:00Z"));
  expect(midnight.get("overdue")?.map((order) => order.number)).toEqual([1, 2, 3, 4]);
  expect([1, 2, 5, 11, 21].map(goodsCount)).toEqual(["1 товар", "2 товара", "5 товаров", "11 товаров", "21 товар"]);
});
