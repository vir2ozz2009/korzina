import type { CartAdjustment } from "./contracts/cart";
import { formatMinor, multiplyMinor } from "./money";
export function favoriteLine(
  line: { variantId: string; lineId?: string; quantity: number },
  adjustments: CartAdjustment[] | undefined,
  currency: string,
) {
  if (line.lineId && line.lineId !== line.variantId) return;
  const favorite = adjustments?.find(
    (a) => a.kind === "favorite_product" && a.allocations?.some((part) => part.variantId === line.variantId),
  );
  const allocation = favorite?.allocations?.find((part) => part.variantId === line.variantId);
  if (!favorite || !allocation?.amount) return;
  return {
    oldMinor: allocation.baseMinor === undefined ? undefined : multiplyMinor(allocation.baseMinor, line.quantity),
    priceReason: `${favorite.label} · −${formatMinor(allocation.amount, currency)}`,
  };
}
