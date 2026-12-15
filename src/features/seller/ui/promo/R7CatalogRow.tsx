import { formatMinor, fromBasisPoints } from "../../../../shared/money";
import { ruPlural } from "../../../../shared/ru-plural";
import { candidates, enabledOffer, type Key, type ProgramKey } from "./mechanics";
import { R7Row } from "./R7Row";

import type { R7HomeState } from "./useR7Home";
export function R7CatalogRow({ id, state }: { id: Key; state: R7HomeState }) {
  const { view, queries, offers, priceCount, activePersonal, open, reason, command, toggle, subtitle, tab, currency } =
    state;

  const v = view(id),
    q = id in queries ? queries[id as ProgramKey] : undefined,
    rows = candidates(offers, id),
    one = rows.length === 1 ? rows[0] : undefined;
  const count =
    id === "price"
      ? priceCount
        ? `${priceCount} ${ruPlural(priceCount, "товар", "товара", "товаров")}`
        : undefined
      : id === "personal"
        ? activePersonal.length
          ? String(activePersonal.length)
          : undefined
        : rows.length > 1
          ? `${rows.length} ${ruPlural(rows.length, "акция", "акции", "акций")}`
          : undefined;
  return (
    <R7Row
      key={id}
      id={id}
      compact={tab === "all"}
      enabledRow={tab === "on" && !state.selection.list}
      title={
        tab === "on" && id === "personal"
          ? "Личные предложения"
          : tab === "on" && id === "price"
            ? "Цены по акции"
            : undefined
      }
      on={v?.on ?? (one && enabledOffer(one))}
      open={() => open(id)}
      disabled={!!reason(id) || q?.isPending || command.busy}
      reason={reason(id)}
      count={count}
      draft={one?.status === "draft"}
      action={
        id === "delivery" && one?.status === "ended"
          ? "Повторить"
          : (v && !v.configured) || (["delivery", "first"].includes(id) && !one)
            ? "Настроить"
            : "Создать"
      }
      toggle={
        v?.configured
          ? () => void toggle(id, undefined, !v.on)
          : one && (enabledOffer(one) || one.status === "disabled")
            ? () => void toggle(id, one, one.status === "disabled")
            : undefined
      }
      subtitle={
        q?.isError
          ? "Не удалось загрузить · Повторить"
          : v?.configured
            ? v.on
              ? v.label
              : `Выключено · было ${id === "friends" ? formatMinor(queries.friends.data?.program.terms?.discountMinor ?? 0, currency) : `${fromBasisPoints(v.rate)}%`}`
            : one
              ? id === "delivery" && one.status === "ended"
                ? "Завершена · повторить"
                : one.status === "disabled"
                  ? `Выключено · было ${formatMinor(one.terms.minimumMinor ?? 0, currency)}`
                  : subtitle(one, tab === "all")
              : undefined
      }
    />
  );
}
