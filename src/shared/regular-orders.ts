import type { CartAdjustment } from "./contracts/cart";

// Presentation only: monetary allocations stay on the order for refunds/cashback.
export function beforeRegularDiscount(totalMinor: number, variantId: string, adjustments?: CartAdjustment[]) {
  return (
    totalMinor +
    (adjustments
      ?.filter((a) => a.source === "regular")
      .flatMap((a) => a.allocations ?? [])
      .filter((a) => a.variantId === variantId)
      .reduce((sum, a) => sum + a.amount, 0) ?? 0)
  );
}
