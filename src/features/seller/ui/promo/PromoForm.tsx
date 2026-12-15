import { CalendarDays, ChevronRight, Hash, UserRound, X } from "lucide-react";
import { useState } from "react";
import type { PromoTerms } from "../../../../shared/contracts/promo";
import { Card } from "../../../../ui/Card";
import { ChipGroup } from "../../../../ui/ChipGroup";
import { IconButton } from "../../../../ui/IconButton";
import { ListItem } from "../../../../ui/ListItem";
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
}: {
  terms: PromoTerms;
  set: (v: PromoTerms) => void;
  currency: string;
  catalog?: PromoCatalog;
  zone: string;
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
  const requiredMinimum = id === "delivery" || (id === "amount" && !!terms.minimumMinor);
  return (
    <div className="r7-promo-form r6-editor r7-revision7">
      <Card>
        <p className="r6-eyebrow">Покупатель увидит</p>
        <div className="r6-sentence">
          <OfferSentence terms={terms} currency={currency} catalog={catalog} open={open} remove={remove} />
        </div>
      </Card>
      <Card>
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
      <div className="r6-additions">
        {[
          ...(!terms.fromDate && !terms.throughDate ? ["Когда действует"] : []),
          ...(!terms.delivery && terms.scope.type === "all" && !group ? ["На какие товары"] : []),
          ...(!terms.minimumMinor && !requiredMinimum ? ["Сумма заказа"] : []),
          ...(!terms.delivery && !terms.minimumQuantity ? ["Минимум товаров"] : []),
          ...(!terms.delivery && terms.discount.type === "percent" && !terms.discount.capMinor && !group
            ? ["Предел скидки"]
            : []),
          ...(!terms.totalLimit ? ["Применений всего"] : []),
          ...(!terms.delivery && !terms.purchase ? ["Кому скидка"] : []),
          ...(!terms.personalLimit && terms.purchase?.mode !== "exact" ? ["Одному покупателю"] : []),
          ...(group && !group.limit ? ["Лимит в заказе"] : []),
        ].map((field) => (
          <button type="button" key={field} onClick={() => open(field)}>
            + {field}
          </button>
        ))}
      </div>
      {terms.kind === "code" && !terms.delivery && (
        <Card>
          <p className="r6-eyebrow">Кто знает код</p>
          <ChipGroup
            label="Кто знает код"
            value={terms.publicInCart ? "all" : "private"}
            onChange={(v) => set({ ...terms, publicInCart: v === "all" })}
            options={[
              { value: "all", label: "Все" },
              { value: "private", label: "Только по рассылке" },
            ]}
          />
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
      <PromoFieldSheet {...{ sheet, setSheet, draft, setDraft, set, currency, catalog, zone, requiredMinimum }} />
    </div>
  );
}
