import { CalendarDays, ChevronRight, Hash, UserRound, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { PromoTerms } from "../../../../shared/contracts/promo";
import { currencyUnit } from "../../../../shared/money";
import { Card } from "../../../../ui/Card";
import { IconButton } from "../../../../ui/IconButton";
import { ListItem } from "../../../../ui/ListItem";
import { Radio } from "../../../../ui/Radio";
import type { PromoCatalog } from "./api";
import { classify } from "./mechanics";
import { OfferSentence, sellerConditions, sentenceTerms } from "./OfferSentence";
import { PromoFieldSheet } from "./PromoFieldSheet";
export function PromoForm({
  terms,
  set,
  currency,
  catalog,
  zone,
  footer,
}: {
  terms: PromoTerms;
  set: (v: PromoTerms) => void;
  currency: string;
  catalog?: PromoCatalog;
  zone: string;
  footer: ReactNode;
}) {
  const [sheet, setSheet] = useState(""),
    [draft, setDraft] = useState(terms);
  const id = classify(terms),
    group = terms.group;
  function open(field: string) {
    setDraft(structuredClone(terms));
    setSheet(field);
  }
  function remove(field: string) {
    const next = { ...terms };
    if (field === "Сумма заказа") delete next.minimumMinor;
    else if (field === "Минимум товаров") delete next.minimumQuantity;
    else if (field === "Предел скидки" && next.discount.type === "percent")
      next.discount = { type: "percent", value: next.discount.value };
    else if (field === "На какие товары") next.scope = { type: "all" };
    set(next);
  }
  const conditions = sellerConditions(id, sentenceTerms(terms, currency, catalog));
  const requiredMinimum = id === "delivery" || (id === "amount" && terms.minimumMinor !== undefined);
  return (
    <div className="r7-promo-form r6-editor r7-revision7">
      <div className="r7-steps">
        <span className="current">1 · Настройка</span>
        <i />
        <span>2 · Сводка</span>
      </div>
      <Card>
        <h2 className="r6-eyebrow">Покупатель увидит</h2>
        <div className="r6-sentence">
          <OfferSentence terms={terms} currency={currency} catalog={catalog} open={open} remove={remove} />
        </div>
        <p className="r7-muted">Нажмите на выделенное, чтобы изменить</p>
      </Card>
      <Card>
        <h2 className="text-title-3">Условия для вас</h2>
        {conditions.length ? (
          conditions.map((c) => (
            <div className="r6-condition" key={c.field + c.label}>
              <span className="r6-condition-icon">
                {c.field === "Когда действует" ? (
                  <CalendarDays size={20} />
                ) : c.field === "Кому скидка" ? (
                  <UserRound size={20} />
                ) : (
                  <Hash size={20} />
                )}
              </span>
              <button type="button" className="r6-condition-value" onClick={() => open(c.field)}>
                {c.label}
              </button>
              {!c.required && (
                <IconButton
                  aria-label={`Убрать: ${c.field}`}
                  onClick={() => {
                    const next = { ...terms };
                    if (c.field === "Когда действует") {
                      delete next.fromDate;
                      delete next.throughDate;
                    }
                    if (c.field === "Применений всего") delete next.totalLimit;
                    if (c.field === "Одному покупателю") delete next.personalLimit;
                    if (c.field === "Лимит в заказе" && next.group)
                      next.group =
                        next.group.type === "bundle"
                          ? { ...next.group, limit: null }
                          : { ...next.group, limit: undefined };
                    set(next);
                  }}
                >
                  <X size={16} />
                </IconButton>
              )}
            </div>
          ))
        ) : (
          <p className="r7-muted">Без срока и ограничений</p>
        )}
      </Card>
      <Card>
        <h2 className="text-title-3">Добавить условие</h2>
        <div className="r6-additions">
          {[
            ...(!terms.fromDate && !terms.throughDate ? [["Срок", "Когда действует"]] : []),
            ...(!terms.delivery && terms.scope.type === "all" && !group
              ? [["Только некоторые товары", "На какие товары"]]
              : []),
            ...(!terms.minimumMinor && !requiredMinimum ? [["От суммы", "Сумма заказа"]] : []),
            ...(!terms.delivery && !terms.minimumQuantity ? [["Минимум товаров", "Минимум товаров"]] : []),
            ...(!terms.delivery && terms.discount.type === "percent" && !terms.discount.capMinor && !group
              ? [[`Не больше … ${currencyUnit(currency)}`, "Предел скидки"]]
              : []),
            ...((!terms.delivery || terms.kind === "code") && !terms.totalLimit
              ? [["Ограничить количество", "Применений всего"]]
              : []),
            ...((!terms.delivery || terms.kind === "code") && !terms.personalLimit && terms.purchase?.mode !== "exact"
              ? [["Один раз на покупателя", "Одному покупателю"]]
              : []),
            ...(!terms.delivery && !terms.purchase && !terms.confirmed
              ? [["Только через Telegram", "Кому скидка"]]
              : []),
            ...(!terms.delivery && !group && !terms.purchase ? [["Кому скидка", "Кому скидка"]] : []),
            ...(group && !group.limit ? [["Лимит в заказе", "Лимит в заказе"]] : []),
          ].map(([label, field]) => (
            <button type="button" key={label} onClick={() => open(field)}>
              + {label}
            </button>
          ))}
        </div>
      </Card>
      {terms.kind === "code" && !terms.delivery && (
        <Card>
          <h2 className="text-title-3">Кто знает код</h2>
          <div className="r6-choices">
            {[
              [true, "Все", "Предложим код в корзине"],
              [false, "Только по рассылке", "Код знают те, кому вы его отправили"],
            ].map(([value, label, hint]) => (
              <div className="r6-choice" data-selected={terms.publicInCart === value} key={String(label)}>
                <Radio
                  name="publicity"
                  label={String(label)}
                  checked={terms.publicInCart === value}
                  onChange={() => set({ ...terms, publicInCart: !!value })}
                />
                <p>{String(hint)}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
      <Card className="r6-name">
        <ListItem
          title="Название для вас"
          value={
            <span>
              {terms.name}
              <ChevronRight size={16} />
            </span>
          }
          onClick={() => open("Название для вас")}
        />
      </Card>
      {footer}
      <PromoFieldSheet {...{ sheet, setSheet, draft, setDraft, set, currency, catalog, zone, requiredMinimum }} />
    </div>
  );
}
