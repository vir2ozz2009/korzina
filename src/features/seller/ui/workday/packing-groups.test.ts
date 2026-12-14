import { expect, it } from "vitest";
import type { SellerPackingRow } from "../../../../shared/contracts/workday";
import { packingOrders, totalRows } from "./packing-groups";

const row = (variantId: string, quantities: number[]): SellerPackingRow => ({
  productId: "bread",
  variantId,
  image: null,
  name: "Хлеб",
  variant: "шт.",
  quantity: quantities.reduce((a, b) => a + b, 0),
  orders: quantities.map((quantity, index) => ({ number: index + 1, name: "Учебный покупатель", quantity })),
});
it("Т-10/11: remaining lines use per-order quantities; day totals merge duplicate order numbers across windows", () => {
  const rows = [row("small", [2, 1]), row("large", [1]), row("small", [3])];
  const orders = packingOrders(rows);
  expect(orders.map((order) => [order.number, order.rows.length, order.rows.map((item) => item.quantity)])).toEqual([
    [1, 2, [5, 1]],
    [2, 1, [1]],
  ]);
  expect(rows[0].quantity).toBe(3);
  const total = totalRows([
    { id: "12:00-14:00", passed: false, count: 2, rows: [rows[0], rows[1]] },
    { id: "18:00-20:00", passed: false, count: 1, rows: [rows[2]] },
  ]);
  expect(total[0].quantity).toBe(6);
  expect(total[0].orders.map((order) => [order.number, order.quantity])).toEqual([
    [1, 5],
    [2, 1],
  ]);
  expect(total[0].orders.reduce((n, order) => n + order.quantity, 0)).toBe(total[0].quantity);
});
