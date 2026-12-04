import type { BuyerOrder } from "../../shared/contracts/buyer-order";
import type { BuyerCompositionEdits, CompositionFloor, OrderLine } from "../../shared/contracts/order-changes";
import { orderLineKey } from "../../shared/contracts/order-changes";
import { addMinor, multiplyMinor } from "../../shared/money";
import { retainedPromos } from "../../shared/retained-order-promos";

export function draftEdits(base: BuyerOrder, draft: OrderLine[]): BuyerCompositionEdits {
  const saved = new Map(base.lines.map((line) => [line.variantId, line]));
  const next = new Map(draft.map((line) => [line.variantId, line]));
  return {
    expectedVersion: base.version,
    edits: [
      ...base.lines
        .filter((line) => (next.get(line.variantId)?.quantity ?? 0) !== line.quantity)
        .map((line) => ({
          kind: "quantity" as const,
          lineId: orderLineKey(line),
          quantity: next.get(line.variantId)?.quantity ?? 0,
        })),
      ...draft
        .filter((line) => !saved.has(line.variantId) && line.quantity > 0)
        .map((line) => ({ kind: "add" as const, variantId: line.variantId, quantity: line.quantity })),
    ],
  };
}
export function previewDraftLine(base: BuyerOrder, line: OrderLine): OrderLine {
  const before = base.lines.find((saved) => saved.variantId === line.variantId);
  return {
    ...line,
    totalMinor:
      before && line.quantity >= before.quantity
        ? addMinor(before.totalMinor, multiplyMinor(line.priceMinor, line.quantity - before.quantity))
        : multiplyMinor(line.priceMinor, line.quantity),
  };
}
export function draftFloorBase(
  base: BuyerOrder,
  draft: OrderLine[],
  reason: CompositionFloor["reason"] = base.compositionAccess?.floor.reason ?? "minimum",
) {
  const gross = addMinor(...draft.map((line) => multiplyMinor(line.priceMinor, line.quantity)));
  if (reason === "minimum" && !base.favoriteProduct?.activeProductId) return gross;
  const saved = new Map(base.lines.map((line) => [line.variantId, line]));
  const adjustments = base.adjustments?.filter((part) => part.groups || part.kind === "favorite_product");
  const savings = addMinor(
    ...draft.flatMap((line) =>
      [...retainedPromos({ ...base, adjustments }, saved.get(line.variantId) ?? line, line.quantity).values()].map(
        (part) => part.amount,
      ),
    ),
  );
  return gross - savings;
}
