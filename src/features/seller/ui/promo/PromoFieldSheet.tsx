import type { PromoTerms } from "../../../../shared/contracts/promo";
import { currencyUnit, fromBasisPoints, minorInput, parseMinorInput, toBasisPoints } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { ChipGroup } from "../../../../ui/ChipGroup";
import { Input } from "../../../../ui/Input";
import { Sheet } from "../../../../ui/Sheet";
import { PromoRestrictionFields } from "./PromoRestrictionFields";
import { PromoScopeFields } from "./PromoScopeFields";
import type { PromoFieldProps } from "./promo-field-props";
export function PromoFieldSheet({
  sheet,
  setSheet,
  draft,
  setDraft,
  set,
  currency,
  catalog,
  zone,
  requiredMinimum,
}: PromoFieldProps) {
  const unit = currencyUnit(currency),
    group = draft.group;
  const value = (n?: number) => (!n ? "" : minorInput(n, currency));
  const patch = (v: Partial<PromoTerms>) => setDraft((p) => ({ ...p, ...v }));
  return (
    <Sheet open={!!sheet} title={sheet} onOpenChange={(v) => !v && setSheet("")} form>
      <div className="r6-sheet-fields">
        {sheet === "Название для вас" && (
          <Input
            label="Название"
            value={draft.name}
            maxLength={120}
            onChange={(e) => patch({ name: e.target.value })}
          />
        )}
        {sheet === "Код" && (
          <>
            <Input
              label="Код"
              value={draft.code ?? ""}
              maxLength={40}
              onChange={(e) => patch({ code: e.target.value })}
            />
            <Button variant="secondary" onClick={() => patch({ code: crypto.randomUUID().slice(0, 8).toUpperCase() })}>
              Придумать
            </Button>
          </>
        )}
        {sheet === "Выгода" && (
          <>
            {!group && !(draft.kind === "automatic" && draft.delivery) && (
              <ChipGroup
                label="Выгода"
                value={draft.delivery ? "delivery" : draft.discount.type}
                options={[
                  { value: "percent", label: "Процент" },
                  { value: "fixed", label: "Сумма" },
                  ...(draft.kind === "code" ? [{ value: "delivery", label: "Доставка" }] : []),
                ]}
                onChange={(v) =>
                  patch({
                    delivery: v === "delivery" || undefined,
                    discount: v === "fixed" ? { type: "fixed", value: 0 } : { type: "percent", value: 0 },
                    ...(v === "delivery" && {
                      scope: { type: "all" },
                      purchase: undefined,
                      confirmed: false,
                      minimumQuantity: undefined,
                      publicInCart: false,
                    }),
                  })
                }
              />
            )}
            <div className="r6-number">
              {!draft.delivery && (
                <Input
                  label={group?.type === "bundle" ? "Цена набора" : "Скидка"}
                  unit={group || draft.discount.type === "fixed" ? unit : "%"}
                  inputMode="decimal"
                  value={
                    group?.type === "bundle"
                      ? value(draft.group?.type === "bundle" ? draft.group.priceMinor : 0)
                      : draft.discount.type === "percent"
                        ? String(fromBasisPoints(draft.discount.value) || "")
                        : value(draft.discount.value)
                  }
                  onChange={(e) =>
                    patch(
                      group?.type === "bundle" && draft.group?.type === "bundle"
                        ? { group: { ...draft.group, priceMinor: parseMinorInput(e.target.value, currency) ?? 0 } }
                        : {
                            discount:
                              draft.discount.type === "percent"
                                ? { ...draft.discount, value: toBasisPoints(e.target.value) }
                                : { type: "fixed", value: parseMinorInput(e.target.value, currency) ?? 0 },
                          },
                    )
                  }
                />
              )}
            </div>
            {!group && !draft.delivery && draft.discount.type === "percent" && (
              <ChipGroup
                label="Процент"
                value={String(fromBasisPoints(draft.discount.value))}
                options={[5, 10, 15, 20].map((n) => ({ value: String(n), label: `${n}%` }))}
                onChange={(v) => patch({ discount: { type: "percent", value: toBasisPoints(v) } })}
              />
            )}
          </>
        )}
        {(sheet === "Купить" || sheet === "В подарок") && draft.group?.type === "gift" && (
          <div className="r6-number">
            <Input
              label={sheet}
              unit="шт."
              inputMode="numeric"
              value={sheet === "Купить" ? draft.group.buy : draft.group.gift}
              onChange={(e) => {
                if (draft.group?.type === "gift")
                  patch({ group: { ...draft.group, [sheet === "Купить" ? "buy" : "gift"]: Number(e.target.value) } });
              }}
            />
          </div>
        )}
        <PromoScopeFields {...{ sheet, setSheet, draft, setDraft, set, currency, catalog, zone, requiredMinimum }} />
        <PromoRestrictionFields
          {...{ sheet, setSheet, draft, setDraft, set, currency, catalog, zone, requiredMinimum }}
        />{" "}
        <Button
          full
          disabled={
            (sheet === "На какие товары" && draft.group?.type === "gift" && draft.scope.type === "all") ||
            (sheet === "Сумма заказа" && requiredMinimum && !draft.minimumMinor)
          }
          onClick={() => {
            set(draft);
            setSheet("");
          }}
        >
          Готово
        </Button>
      </div>
    </Sheet>
  );
}
