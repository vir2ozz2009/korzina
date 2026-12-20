import type { Cart } from "../../../shared/contracts/cart";
import type { TopupGoal } from "../../../shared/contracts/cart-topup";
import { formatMinor, proportionMinor } from "../../../shared/money";

type Hint = NonNullable<NonNullable<Cart["promo"]>["hint"]>;

export function matchesCodeMinimum(promo: Cart["promo"], goal: TopupGoal | undefined, hint?: Hint) {
  return (
    promo?.reason === "minimum" &&
    (goal ? goal.matchesCodeMinimum : hint?.type === "code") &&
    (goal ?? hint)?.missingMinor === promo.missingMinor
  );
}

export function topupProgress(goal: TopupGoal | undefined) {
  return goal
    ? proportionMinor(100, Math.max(0, Math.min(goal.baseMinor, goal.thresholdMinor)), goal.thresholdMinor, "nearest")
    : 0;
}

export function topupCopy(currency: string, goal: TopupGoal | null | undefined, hint?: Hint) {
  const value = goal ?? hint;
  if (!value) return;
  const rest = `Ещё ${formatMinor(value.missingMinor, currency)}`;
  const kind = goal?.kind ?? hint?.type;
  switch (kind) {
    case "minimum":
      return `${rest} до минимальной суммы`;
    case "delivery":
      return `${rest} до бесплатной доставки`;
    default:
      return `${rest} — скидка ${value.label}${goal?.scopeName ? ` · ${goal.scopeName}` : ""}`;
  }
}
