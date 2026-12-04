import type { OrderSnapshot } from "./contracts/checkout";
import type { CompositionFloor } from "./contracts/order-changes";

type Conditions = Pick<OrderSnapshot, "minimumMinor" | "deliveryBenefit" | "adjustments" | "compositionConditions">;
export function savedCompositionConditions(snapshot: Conditions): CompositionFloor[] {
  if (snapshot.compositionConditions) return snapshot.compositionConditions;
  return [
    { amountMinor: snapshot.minimumMinor ?? 0, reason: "minimum" },
    ...(snapshot.deliveryBenefit
      ? [{ amountMinor: snapshot.deliveryBenefit.terms?.minimumMinor ?? 0, reason: "delivery" as const }]
      : []),
    ...(snapshot.adjustments ?? []).flatMap((adjustment) =>
      adjustment.code && adjustment.minimumMinor
        ? [{ amountMinor: adjustment.minimumMinor, reason: "discount" as const }]
        : [],
    ),
  ];
}
export function highestCompositionFloor(snapshot: Conditions) {
  return savedCompositionConditions(snapshot).reduce(
    (highest, floor) => (floor.amountMinor > highest.amountMinor ? floor : highest),
    { amountMinor: 0, reason: "minimum" } as CompositionFloor,
  );
}
