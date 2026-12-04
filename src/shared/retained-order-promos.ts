import type { CartAdjustment } from "./contracts/cart";
import type { OrderSnapshot } from "./contracts/checkout";
import { type OrderLine, orderLineKey } from "./contracts/order-changes";
import { allocateMinor, multiplyMinor } from "./money";

type Allocation = NonNullable<CartAdjustment["allocations"]>[number];

function retainAllocation(
  part: Allocation,
  previous: OrderLine,
  quantity: number,
  ungrouped: number,
  remaining: { value: number },
): Allocation {
  if (!part.units) {
    const kept = Math.min(quantity, ungrouped);
    const [amount] = allocateMinor(part.amount, [kept, ungrouped - kept]);
    return { ...part, amount };
  }
  const units = [];
  let gifts = 0;
  let amount = 0;
  for (const unit of part.units.toSorted((a, b) => b.paidMinor - a.paidMinor)) {
    const kept = Math.min(unit.quantity, remaining.value);
    if (!kept) break;
    remaining.value -= kept;
    units.push({ ...unit, quantity: kept });
    if (part.gifts && unit.paidMinor === 0) gifts += kept;
    amount += multiplyMinor(previous.priceMinor - unit.paidMinor, kept);
  }
  return { ...part, amount, units, gifts: gifts || undefined };
}

export function retainedPromos(
  snapshot: Pick<OrderSnapshot, "adjustments" | "favoriteProduct">,
  line: OrderLine,
  quantity: number,
) {
  if (orderLineKey(line) !== line.variantId) return new Map<Allocation, Allocation>();
  const hasFavorite =
    snapshot.favoriteProduct?.activeProductId || snapshot.adjustments?.some((item) => item.kind === "favorite_product");
  const added = line.undiscountedQuantity ?? 0;
  const originalQuantity = line.quantity - added;
  quantity = Math.max(0, quantity - added);
  const parts =
    snapshot.adjustments
      ?.filter((item) => !hasFavorite || item.kind !== "cashback")
      .flatMap(({ allocations }) => allocations?.filter(({ variantId }) => variantId === line.variantId) ?? []) ?? [];
  const ungrouped =
    originalQuantity - parts.flatMap(({ units }) => units ?? []).reduce((sum, unit) => sum + unit.quantity, 0);
  if (hasFavorite) {
    const kept = new Map<Allocation, Allocation>();
    let remaining = Math.max(0, quantity - ungrouped);
    // Match cashbackDecrease: ordinary units first, then the highest original paid
    // shares across every positional benefit. Stable ties follow the saved unit order.
    const runs = parts
      .flatMap((part) => (part.units ?? []).map((unit) => ({ part, unit })))
      .sort((a, b) => b.unit.paidMinor - a.unit.paidMinor);
    for (const part of parts) {
      if (part.units) {
        kept.set(part, { ...part, amount: 0, units: [], gifts: undefined });
        continue;
      }
      const count = Math.min(ungrouped, quantity);
      const low = ungrouped ? Math.floor(part.amount / ungrouped) : 0;
      const lowCount = ungrouped ? ungrouped - (part.amount % ungrouped) : 0;
      kept.set(part, { ...part, amount: low * count + Math.max(0, count - lowCount) });
    }
    for (const { part, unit } of runs) {
      const count = Math.min(remaining, unit.quantity);
      if (!count) break;
      remaining -= count;
      const allocation = kept.get(part);
      if (!allocation) throw new Error("Missing original allocation");
      allocation.units?.push({ ...unit, quantity: count });
      allocation.amount += multiplyMinor(line.priceMinor - unit.paidMinor, count);
      if (part.gifts && unit.paidMinor === 0) allocation.gifts = (allocation.gifts ?? 0) + count;
    }
    return kept;
  }
  const remaining = { value: Math.max(0, quantity - ungrouped) };
  return new Map(parts.map((part) => [part, retainAllocation(part, line, quantity, ungrouped, remaining)]));
}
