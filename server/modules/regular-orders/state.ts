import type { RegularSelection, RegularState } from "../../../src/shared/contracts/regular-orders";
import { ApiError } from "../../../src/shared/errors";
import { regularProgram } from "./program";
import { subscription } from "./service";

export function regularState(
  storage: DurableObjectStorage,
  customer: string | null,
  telegram: boolean,
  promotions: boolean,
  now = Date.now(),
): RegularState {
  const row = customer ? subscription(storage, customer) : undefined;
  const cart = customer
    ? storage.sql
        .exec<{ regular_selection: string | null; revision: number }>(
          "SELECT regular_selection,revision FROM carts WHERE customer=?",
          customer,
        )
        .toArray()[0]
    : undefined;
  const offer =
    row?.offer_id && promotions
      ? storage.sql
          .exec<{ rateBps: number; throughDate: string }>(
            `SELECT json_extract(terms,'$.discount.value') AS rateBps,json_extract(terms,'$.throughDate') AS throughDate
    FROM promo_offers p WHERE id=? AND state='published' AND ends_at>? AND NOT EXISTS(SELECT 1 FROM promo_uses u WHERE u.offer_id=p.id AND released_at IS NULL)`,
            row.offer_id,
            now,
          )
          .toArray()[0]
      : undefined;
  return {
    program: regularProgram(storage),
    telegram,
    promotions,
    enabled: !!row?.enabled,
    period: row?.period ?? 7,
    version: row?.version ?? 0,
    cartRevision: cart?.revision ?? 0,
    selection: cart?.regular_selection ? JSON.parse(cart.regular_selection) : null,
    offer: offer || null,
  };
}
export function selectRegular(
  storage: DurableObjectStorage,
  customer: string,
  input: { period: 7 | 14 | 30 | null; expectedRevision: number; expectedVersion: number; programVersion: number },
  telegram: boolean,
) {
  const row = subscription(storage, customer),
    program = regularProgram(storage);
  if ((row?.version ?? 0) !== input.expectedVersion || program.version !== input.programVersion)
    throw new ApiError("VERSION_CONFLICT", "Условия изменились. Проверьте корзину");
  if (input.period !== null && (!telegram || !program.active))
    throw new ApiError("QUOTE_CHANGED", "Регулярные заказы недоступны. Подтвердите обычный заказ");
  const selection: RegularSelection | null =
    input.period === null
      ? null
      : { period: input.period, expectedVersion: input.expectedVersion, programVersion: input.programVersion };
  const update = storage.sql.exec(
    "UPDATE carts SET regular_selection=?,revision=revision+1 WHERE customer=? AND revision=?",
    selection ? JSON.stringify(selection) : null,
    customer,
    input.expectedRevision,
  );
  if (!update.rowsWritten) throw new ApiError("VERSION_CONFLICT", "Корзина изменилась. Обновите её");
}
