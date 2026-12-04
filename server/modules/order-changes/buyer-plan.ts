import type {
  BuyerCompositionEdits,
  CompositionFloor,
  CompositionLine,
} from "../../../src/shared/contracts/order-changes";
import { orderLineKey } from "../../../src/shared/contracts/order-changes";
import { ApiError } from "../../../src/shared/errors";
import { addMinor, allocateMinor, multiplyMinor } from "../../../src/shared/money";
import { retainedPromos } from "../../../src/shared/retained-order-promos";
import type { ShopEnv } from "../../shop/env";
import { cashbackDecrease, compositionPointsReturn } from "../cashback/returns";
import { type ChangeState, compositionTotals, pendingComposition } from "./state";
import { replacementLine, replacementOffers } from "./stock";

export function buyerCompositionAccess({ row, work, snapshot }: Pick<ChangeState, "row" | "work" | "snapshot">) {
  if (snapshot.minimumMinor === undefined) return "Изменение заказа недоступно";
  if (row.status === "ready") return "Заказ уже собран, изменить его нельзя";
  if (work.handedOff || (row.status !== "placed" && row.status !== "accepted")) return "Изменение заказа недоступно";
  if (pendingComposition(work.composition)) return "Сначала ответьте на замену";
  return undefined;
}

export function requireBuyerComposition(state: ChangeState, version: number) {
  const reason = buyerCompositionAccess(state);
  if (reason)
    throw new ApiError(pendingComposition(state.work.composition) ? "ANOTHER_CHANGE_PENDING" : "ORDER_CLOSED", reason);
  if (state.row.version !== version) throw new ApiError("VERSION_CONFLICT", "Заказ изменился");
}

export function compositionFloor({ snapshot }: ChangeState): CompositionFloor {
  const floors: CompositionFloor[] = [{ amountMinor: snapshot.minimumMinor ?? 0, reason: "minimum" }];
  if (snapshot.deliveryBenefit)
    floors.push({ amountMinor: snapshot.deliveryBenefit.terms?.minimumMinor ?? 0, reason: "delivery" });
  for (const adjustment of snapshot.adjustments ?? [])
    if (adjustment.code && adjustment.minimumMinor)
      floors.push({ amountMinor: adjustment.minimumMinor, reason: "discount" });
  return floors.reduce((highest, floor) => (floor.amountMinor > highest.amountMinor ? floor : highest));
}

export function planBuyerComposition(env: ShopEnv["Bindings"], state: ChangeState, input: BuyerCompositionEdits) {
  requireBuyerComposition(state, input.expectedVersion);
  const { snapshot } = state;
  const byId = new Map(snapshot.lines.map((line) => [orderLineKey(line), line]));
  const byVariant = new Map(snapshot.lines.map((line) => [line.variantId, line]));
  const requested = input.edits.flatMap((edit) => {
    if (edit.kind === "add") return [edit.variantId];
    const line = byId.get(edit.lineId);
    return line && edit.quantity > line.quantity ? [line.variantId] : [];
  });
  const offers = replacementOffers(env, requested, true);
  const checkedOffer = (variantId: string, quantity: number, lineId?: string) => {
    try {
      return replacementLine(env, offers.get(variantId), quantity, lineId);
    } catch (error) {
      if (error instanceof ApiError && error.code === "STOCK_CHANGED")
        throw new ApiError("STOCK_CHANGED", error.message, { variantId, available: offers.get(variantId)?.stock ?? 0 });
      throw error;
    }
  };
  const seen = new Set<string>();
  const lines = input.edits.map<CompositionLine>((edit) => {
    const before = edit.kind === "quantity" ? byId.get(edit.lineId) : byVariant.get(edit.variantId);
    if (edit.kind === "quantity" && !before) throw new ApiError("VALIDATION", "Позиция заказа недоступна");
    let id = before ? orderLineKey(before) : edit.kind === "add" ? edit.variantId : edit.lineId;
    if (!before && byId.has(id)) {
      let suffix = 0;
      do {
        id = `buyer:${state.row.version}:${input.edits.indexOf(edit)}:${suffix++}`;
      } while (byId.has(id) || seen.has(id));
    }
    if (seen.has(id)) throw new ApiError("VALIDATION", "Позиция отмечена несколько раз");
    seen.add(id);
    const quantity = edit.quantity;
    if (before && quantity === before.quantity) throw new ApiError("VALIDATION", "Количество не изменилось");
    if (!before && edit.kind === "add") {
      const after = checkedOffer(edit.variantId, quantity, id === edit.variantId ? undefined : id);
      return { id, kind: "add", status: "applied", before: null, after, deltaMinor: after.totalMinor };
    }
    if (!before) throw new ApiError("VALIDATION", "Позиция заказа недоступна");
    if (quantity > before.quantity) {
      checkedOffer(before.variantId, quantity - before.quantity);
      const deltaMinor = multiplyMinor(before.priceMinor, quantity - before.quantity);
      const after = {
        ...before,
        quantity,
        totalMinor: addMinor(before.totalMinor, deltaMinor),
        undiscountedQuantity: (before.undiscountedQuantity ?? 0) + quantity - before.quantity,
      };
      return { id, kind: "increase", status: "applied", before, after, deltaMinor };
    }
    const added = before.undiscountedQuantity ?? 0;
    const ordinary = Math.min(added, quantity);
    const originalQuantity = before.quantity - added;
    const keptOriginal = quantity - ordinary;
    const grouped = snapshot.adjustments?.some(({ allocations }) => allocations?.some(({ units }) => units));
    const savings = grouped
      ? addMinor(...[...retainedPromos(snapshot, before, quantity).values()].map((part) => part.amount))
      : allocateMinor(before.promoSavingsMinor ?? 0, [keptOriginal, originalQuantity - keptOriginal])[0];
    const totalMinor = quantity
      ? ((snapshot.cashback ? cashbackDecrease(env.storage, state.row.number, before, quantity) : undefined) ??
        multiplyMinor(before.priceMinor, quantity) - savings)
      : 0;
    const after = quantity
      ? { ...before, quantity, totalMinor, promoSavingsMinor: savings, undiscountedQuantity: ordinary }
      : null;
    return {
      id,
      kind: after ? "decrease" : "remove",
      status: "applied",
      before,
      after,
      deltaMinor: totalMinor - before.totalMinor,
    };
  });
  const result = new Map(byId);
  for (const line of lines) {
    if (line.after) result.set(line.id, line.after);
    else result.delete(line.id);
  }
  if (!result.size) throw new ApiError("VALIDATION", "Чтобы убрать всё, отмените заказ");
  const next = [...result.values()];
  const gross = addMinor(...next.map((line) => multiplyMinor(line.priceMinor, line.quantity)));
  const positional = snapshot.adjustments?.filter((part) => part.groups || part.kind === "favorite_product") ?? [];
  const positionalSavings = addMinor(
    ...next.flatMap((line) =>
      [
        ...retainedPromos(
          { ...snapshot, adjustments: positional },
          byId.get(orderLineKey(line)) ?? line,
          line.quantity,
        ).values(),
      ].map((part) => part.amount),
    ),
  );
  const floor = compositionFloor(state);
  const base =
    floor.reason === "minimum" && !snapshot.favoriteProduct?.activeProductId ? gross : gross - positionalSavings;
  if (base < floor.amountMinor) throw new ApiError("MIN_ORDER_SUM", "Сумма товаров ниже допустимой", { floor });
  const currentMinor = addMinor(snapshot.deliveryMinor, ...next.map((line) => line.totalMinor));
  const totals = compositionTotals(state, snapshot.totalMinor, currentMinor, true);
  const restoredPointsMinor = compositionPointsReturn(env.storage, state.row.number, lines);
  const quote = JSON.stringify({
    number: state.row.number,
    version: state.row.version,
    lines: lines.map((line) => [
      line.id,
      line.kind,
      line.after?.variantId,
      line.after?.quantity,
      line.after?.priceMinor,
      line.after?.totalMinor,
    ]),
    totals,
    floor,
    restoredPointsMinor,
  });
  return { lines, totals, floor, restoredPointsMinor, quote };
}
