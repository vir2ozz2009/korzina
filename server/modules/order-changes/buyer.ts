import { savedCompositionConditions } from "../../../src/shared/composition-conditions";
import type { BuyerCompositionEdits } from "../../../src/shared/contracts/order-changes";
import { orderLineKey } from "../../../src/shared/contracts/order-changes";
import { ApiError } from "../../../src/shared/errors";
import type { CommandIdentity } from "../../middleware/idempotency";
import { executeCommand } from "../../shop/commands";
import type { ShopEnv } from "../../shop/env";
import { buyerOrder, buyerOrderRow } from "../checkout/buyer-orders";
import { applyLines } from "./apply-lines";
import { planBuyerComposition } from "./buyer-plan";
import { readChangeState } from "./state";
import { reserveReplacement } from "./stock";
import { writeOrderChange } from "./write";

type Shop = ShopEnv["Bindings"];
export function quoteBuyerComposition(env: Shop, customer: string, number: number, input: BuyerCompositionEdits) {
  return planBuyerComposition(env, readChangeState(buyerOrderRow(env.storage, customer, number)), input);
}

export function saveBuyerComposition(
  env: Shop,
  customer: string,
  number: number,
  input: BuyerCompositionEdits & { quote: string },
  identity: CommandIdentity,
) {
  const { storage } = env;
  // Recheck ownership even before returning a stored result (e.g. after profile merge).
  buyerOrderRow(storage, customer, number);
  const result = executeCommand(storage, env.db, `composition:self:${customer}:${number}`, identity, () => {
    const state = readChangeState(buyerOrderRow(storage, customer, number));
    const plan = planBuyerComposition(env, state, input);
    if (plan.quote !== input.quote) throw new ApiError("QUOTE_CHANGED", "Итог изменился. Проверьте новую сумму", plan);
    const now = Date.now();
    const reserved = new Set<string>();
    const stock = new Set(state.snapshot.reservedStock ?? state.snapshot.lines.map(orderLineKey));
    for (const line of plan.lines) {
      const delta = (line.after?.quantity ?? 0) - (line.before?.quantity ?? 0);
      if (delta > 0 && line.after) {
        if (reserveReplacement(env, { ...line.after, quantity: delta })) reserved.add(line.id);
      } else if (delta < 0 && line.before && stock.has(line.id)) {
        storage.sql.exec(
          "UPDATE variants SET stock=stock+?,stock_revision=stock_revision+1 WHERE id=? AND stock IS NOT NULL",
          -delta,
          line.before.variantId,
        );
      }
    }
    state.work.composition = {
      id: crypto.randomUUID(),
      by: "buyer",
      createdAt: now,
      expiresAt: null,
      originalMinor: state.snapshot.totalMinor,
      lines: plan.lines,
    };
    state.snapshot.compositionConditions ??= savedCompositionConditions(state.snapshot);
    applyLines(storage, state, plan.lines, reserved);
    const id = writeOrderChange(
      storage,
      state,
      customer,
      "composition.applied",
      { by: "buyer", changeId: state.work.composition.id, lines: plan.lines, totals: plan.totals },
      now,
    );
    storage.sql.exec(
      "INSERT INTO workday_notice(id,kind,order_number,expires_at) VALUES(?,'composition',?,?)",
      `composition:${id}`,
      number,
      now + 86_400_000,
    );
    return { status: 200, body: buyerOrder(state.row, storage) };
  });
  env.changes.order(number);
  env.changes.catalog();
  return result.body;
}
