import type { SellerPackingList, SellerPackingRow } from "../../../../shared/contracts/workday";

export function totalRows(windows: SellerPackingList["windows"]) {
  const result = new Map<string, SellerPackingRow>();
  for (const { rows } of windows)
    for (const row of rows) {
      const key = JSON.stringify([row.productId, row.variantId]);
      const previous = result.get(key);
      const orders = new Map<number, SellerPackingRow["orders"][number]>();
      for (const order of [...(previous?.orders ?? []), ...row.orders]) {
        const known = orders.get(order.number);
        orders.set(order.number, { ...order, quantity: (known?.quantity ?? 0) + order.quantity });
      }
      result.set(key, { ...row, quantity: (previous?.quantity ?? 0) + row.quantity, orders: [...orders.values()] });
    }
  return [...result.values()];
}

export function packingOrders(rows: SellerPackingRow[]) {
  const result = new Map<number, { number: number; name: string | null; rows: SellerPackingRow[] }>();
  for (const row of rows)
    for (const order of row.orders) {
      const group = result.get(order.number) ?? { number: order.number, name: order.name, rows: [] };
      const previous = group.rows.find((item) => item.productId === row.productId && item.variantId === row.variantId);
      if (previous) previous.quantity += order.quantity;
      else group.rows.push({ ...row, quantity: order.quantity, orders: [order] });
      result.set(order.number, group);
    }
  return [...result.values()].sort((a, b) => a.number - b.number);
}
