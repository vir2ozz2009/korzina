import { ruPlural } from "../../../../shared/ru-plural";
import { candidates, enabledOffer, type Key, type ProgramKey } from "./mechanics";
import { R7Row } from "./R7Row";

import type { R7HomeState } from "./useR7Home";
export function R7CatalogRow({ id, state }: { id: Key; state: R7HomeState }) {
  const { view, queries, offers, priceCount, activePersonal, open, reason, command, toggle, subtitle, tab } = state;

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
      on={v?.on ?? (one && enabledOffer(one))}
      open={() => open(id)}
      disabled={!!reason(id) || q?.isPending || command.busy}
      reason={reason(id)}
      count={count}
      draft={one?.status === "draft"}
      action={(v && !v.configured) || (id === "delivery" && !one) ? "Настроить" : "Создать"}
      toggle={
        v?.configured
          ? () => void toggle(id, undefined, !v.on)
          : one && enabledOffer(one)
            ? () => void toggle(id, one)
            : undefined
      }
      subtitle={
        q?.isError
          ? "Не удалось загрузить · Повторить"
          : v
            ? v.on
              ? v.label
              : `Выключено · было ${v.label}`
            : one
              ? subtitle(one, tab === "all")
              : undefined
      }
    />
  );
}
