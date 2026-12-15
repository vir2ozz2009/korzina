import type { PromoTerms } from "../../../../shared/contracts/promo";
import { calendarDate, shopDateTime } from "../../../../shared/datetime";
import { currencyUnit, minorInput, parseMinorInput } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { ChipGroup } from "../../../../ui/ChipGroup";
import { Input } from "../../../../ui/Input";
import { Radio } from "../../../../ui/Radio";
import { Switch } from "../../../../ui/Switch";
import type { PromoFieldProps } from "./promo-field-props";
export function PromoRestrictionFields({ sheet, draft, setDraft, currency, zone, requiredMinimum }: PromoFieldProps) {
  const unit = currencyUnit(currency),
    cap = draft.discount.type === "percent" ? draft.discount.capMinor : undefined;
  const value = (n?: number) => (n === undefined ? "" : minorInput(n, currency));
  const patch = (v: Partial<PromoTerms>) => setDraft((p) => ({ ...p, ...v }));
  return (
    <>
      {" "}
      {[
        "Сумма заказа",
        "Минимум товаров",
        "Предел скидки",
        "Применений всего",
        "Одному покупателю",
        "Лимит в заказе",
      ].includes(sheet) && (
        <>
          <div className="r6-number">
            <Input
              label={sheet}
              inputMode="decimal"
              unit={["Сумма заказа", "Предел скидки"].includes(sheet) ? unit : "шт."}
              value={
                sheet === "Сумма заказа"
                  ? draft.minimumMinor
                    ? value(draft.minimumMinor)
                    : ""
                  : sheet === "Предел скидки"
                    ? value(cap)
                    : String(
                        (sheet === "Минимум товаров"
                          ? draft.minimumQuantity
                          : sheet === "Применений всего"
                            ? draft.totalLimit
                            : sheet === "Одному покупателю"
                              ? draft.personalLimit
                              : draft.group?.limit) ?? "",
                      )
              }
              onChange={(e) => {
                const n = Number(e.target.value) || undefined,
                  m = parseMinorInput(e.target.value, currency) || undefined;
                patch(
                  sheet === "Сумма заказа"
                    ? { minimumMinor: m }
                    : sheet === "Предел скидки" && draft.discount.type === "percent"
                      ? { discount: { ...draft.discount, capMinor: m } }
                      : sheet === "Минимум товаров"
                        ? { minimumQuantity: n }
                        : sheet === "Применений всего"
                          ? { totalLimit: n }
                          : sheet === "Одному покупателю"
                            ? { personalLimit: n }
                            : draft.group
                              ? { group: { ...draft.group, limit: n } }
                              : {},
                );
              }}
            />
          </div>
          {!(sheet === "Сумма заказа" && requiredMinimum) && (
            <Button
              variant="secondary"
              onClick={() => {
                if (sheet === "Сумма заказа") patch({ minimumMinor: undefined });
                else if (sheet === "Предел скидки" && draft.discount.type === "percent")
                  patch({ discount: { type: "percent", value: draft.discount.value } });
                else if (sheet === "Минимум товаров") patch({ minimumQuantity: undefined });
                else if (sheet === "Применений всего") patch({ totalLimit: undefined });
                else if (sheet === "Одному покупателю") patch({ personalLimit: undefined });
                else if (draft.group)
                  patch({
                    group:
                      draft.group.type === "bundle"
                        ? { ...draft.group, limit: null }
                        : { ...draft.group, limit: undefined },
                  });
              }}
            >
              Без {sheet === "Сумма заказа" || sheet === "Минимум товаров" ? "минимума" : "лимита"}
            </Button>
          )}
        </>
      )}
      {sheet === "Кому скидка" && (
        <>
          <div className="r6-choices">
            {[
              ["", "Всем, на любой заказ"],
              ["first", "Только на первый заказ"],
              ["from", "Начиная с заказа №…"],
              ["exact", "Только на заказ №…"],
            ].map(([v, label]) => (
              <div className="r6-choice" key={v}>
                <Radio
                  name="purchase"
                  label={label}
                  checked={
                    (draft.purchase?.mode === "exact" && draft.purchase.number === 1
                      ? "first"
                      : (draft.purchase?.mode ?? "")) === v
                  }
                  onChange={() =>
                    patch({
                      purchase: v
                        ? {
                            mode: v === "from" ? "from" : "exact",
                            number: v === "first" ? 1 : v === "from" ? 3 : 2,
                          }
                        : undefined,
                      confirmed: v ? true : draft.confirmed,
                    })
                  }
                />
              </div>
            ))}
          </div>
          {draft.purchase && draft.purchase.number !== 1 && (
            <Input
              label="Номер заказа"
              type="number"
              value={draft.purchase.number}
              onChange={(e) =>
                draft.purchase && patch({ purchase: { ...draft.purchase, number: Number(e.target.value) } })
              }
            />
          )}
          <Switch
            label="Только вошедшим через Telegram"
            checked={draft.confirmed || !!draft.purchase || !!draft.personalLimit}
            disabled={!!draft.purchase || !!draft.personalLimit}
            onChange={(e) => patch({ confirmed: e.target.checked })}
          />
          <p className="r7-muted">Так один человек не получит скидку дважды</p>
        </>
      )}
      {sheet === "Когда действует" && (
        <>
          <ChipGroup
            label="Когда действует"
            value="custom"
            options={[
              { value: "none", label: "Без срока" },
              { value: "week", label: "До конца недели" },
              { value: "month", label: "До конца месяца" },
              { value: "custom", label: "Свои даты" },
            ]}
            onChange={(v) => {
              const today = shopDateTime(Date.now(), zone).date;
              patch({
                fromDate: undefined,
                throughDate:
                  v === "none"
                    ? undefined
                    : v === "week"
                      ? calendarDate(today, 7 - Number(new Date(`${today}T12:00:00Z`).getUTCDay() || 7))
                      : v === "month"
                        ? calendarDate(`${calendarDate(`${today.slice(0, 7)}-01`, 32).slice(0, 7)}-01`, -1)
                        : draft.throughDate,
              });
            }}
          />
          <div className="r6-date-fields">
            <Input
              type="date"
              label="С"
              value={draft.fromDate ?? ""}
              onChange={(e) => patch({ fromDate: e.target.value || undefined })}
            />
            <Input
              type="date"
              label="По включительно"
              value={draft.throughDate ?? ""}
              onChange={(e) => patch({ throughDate: e.target.value || undefined })}
            />
          </div>
        </>
      )}
    </>
  );
}
