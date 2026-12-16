import type { z } from "zod";
import type { RestockState, restockSelect } from "../../../src/shared/contracts/made-to-order";
import { ApiError } from "../../../src/shared/errors";
import type { CommandIdentity } from "../../middleware/idempotency";
import { executeCommand } from "../../shop/commands";
import type { ShopEnv } from "../../shop/env";

export function restockStates(storage: DurableObjectStorage, customer: string, ids: string[]): RestockState[] {
  return storage.sql
    .exec<{ variantId: string; wave: number; revision: number; selected: number; available: number }>(
      `SELECT v.id AS variantId,coalesce(w.wave,0) AS wave,coalesce(a.revision,0) AS revision,coalesce(a.selected,0) AS selected,
     (v.stock=0 AND v.visible=1 AND v.product_available=1 AND v.product_paused=0 AND v.sale_pause IS NULL
      AND v.made_to_order=0 AND NOT s.hide_out_of_stock) AS available
     FROM variants v CROSS JOIN catalog_state s LEFT JOIN restock_waves w ON w.variant_id=v.id
     LEFT JOIN restock_asks a ON a.variant_id=v.id AND a.customer=? AND a.wave=coalesce(w.wave,0)
     WHERE s.id=1 AND v.id IN (SELECT value FROM json_each(?))`,
      customer,
      JSON.stringify(ids),
    )
    .toArray()
    .map((row) => ({ ...row, selected: !!row.selected, available: !!row.available }));
}
export function selectRestock(
  env: ShopEnv["Bindings"],
  customer: string,
  input: z.infer<typeof restockSelect>,
  key: CommandIdentity,
) {
  if (!env.features.restockAsk) throw new ApiError("FORBIDDEN", "Просьбы недоступны");
  return executeCommand(env.storage, env.db, `restock:${customer}`, key, () => {
    const state = restockStates(env.storage, customer, [input.variantId])[0];
    if (!state?.available) throw new ApiError("STOCK_CHANGED", "Товар больше недоступен для просьбы", { state });
    if (state.wave !== input.wave || state.revision !== input.expectedRevision)
      throw new ApiError("VERSION_CONFLICT", "Просьба изменилась", { state });
    env.storage.sql.exec(
      `INSERT INTO restock_asks(variant_id,customer,wave,revision,selected) VALUES(?,?,?,1,?)
      ON CONFLICT(variant_id,customer) DO UPDATE SET wave=excluded.wave,revision=restock_asks.revision+1,selected=excluded.selected`,
      input.variantId,
      customer,
      state.wave,
      Number(input.selected),
    );
    return { status: 200, body: { ...state, revision: state.revision + 1, selected: input.selected } };
  }).body;
}
export function mergeRestock(storage: DurableObjectStorage, guest: string, account: string) {
  storage.sql.exec(
    `INSERT INTO restock_asks(variant_id,customer,wave,revision,selected)
    SELECT a.variant_id,?,a.wave,a.revision+1,a.selected FROM restock_asks a
    LEFT JOIN restock_waves w ON w.variant_id=a.variant_id
    WHERE a.customer=? AND a.wave=coalesce(w.wave,0)
    ON CONFLICT(variant_id,customer) DO UPDATE SET selected=max(restock_asks.selected,excluded.selected),
     revision=max(restock_asks.revision,excluded.revision)+1`,
    account,
    guest,
  );
  storage.sql.exec("DELETE FROM restock_asks WHERE customer=?", guest);
}
