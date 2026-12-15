import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { ChipGroup } from "../../../../ui/ChipGroup";
import { classify, enabledOffer, type Key } from "./mechanics";
import { PromoPriceTile } from "./PromoPresentation";
import { R7Row } from "./R7Row";

import type { R7HomeState } from "./useR7Home";
export function R7List({ state }: { state: R7HomeState }) {
  const { selection, patch, open, prices, currency, nav, listRows, subtitle, openOffer, toggle } = state;
  if (state.history.isError && ["history", "all"].includes(selection.filter))
    return (
      <Card>
        <p>Не удалось загрузить историю</p>
        <Button variant="secondary" onClick={() => void state.history.refetch()}>
          Повторить
        </Button>
      </Card>
    );
  return (
    <>
      {selection.list !== "price" && (
        <ChipGroup
          label="Статус акции"
          value={selection.filter}
          onChange={(v) => patch({ filter: v })}
          options={[
            { value: "active", label: "Действуют" },
            { value: "draft", label: "Черновики" },
            { value: "history", label: "История" },
            { value: "all", label: "Все" },
          ]}
        />
      )}
      <Button
        full
        size="lg"
        onClick={() =>
          selection.list && !["history", "drafts"].includes(selection.list)
            ? open(selection.list as Key, true)
            : patch({ list: null, tab: "goals" })
        }
      >
        Создать акцию
      </Button>
      {selection.list === "price" ? (
        prices.map((p) => (
          <PromoPriceTile
            key={p.variantId}
            price={p}
            currency={currency}
            onClick={() =>
              nav.open(`/seller/products/${p.productId}`, { variant: p.variantId, back: nav.location.href })
            }
          />
        ))
      ) : (
        <Card className="r7-list-card">
          {listRows.length ? (
            listRows.map((o) => (
              <R7Row
                key={o.id}
                id={classify(o.terms)}
                title={o.terms.name}
                subtitle={subtitle(o)}
                open={() => (o.personalListing ? nav.openCustomer(`/seller/personal-offers/${o.id}`) : openOffer(o))}
                on={enabledOffer(o)}
                toggle={enabledOffer(o) ? () => void toggle(classify(o.terms), o) : undefined}
                draft={o.status === "draft"}
                count={!enabledOffer(o) && o.status !== "draft" ? " " : undefined}
              />
            ))
          ) : (
            <p className="r7-muted py-4">Пока ничего нет</p>
          )}
        </Card>
      )}
    </>
  );
}
