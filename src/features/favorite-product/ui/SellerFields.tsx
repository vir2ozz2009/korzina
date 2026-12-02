import { ChevronDown } from "lucide-react";
import { type ReactNode, useState } from "react";
import { currencyUnit, parseMinorInput } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Input } from "../../../ui/Input";
import { day, draftOf, type Fields } from "../seller-form";
import { zoneLabel } from "./Conditions";
export function Radios({
  title,
  labels,
  second,
  change,
}: {
  title: string;
  labels: [string, string];
  second: boolean;
  change: (second: boolean) => void;
}) {
  return (
    <fieldset className="favorite-field-choices">
      <legend>{title}</legend>
      {labels.map((l, i) => (
        <label key={l}>
          <input type="radio" name={title} checked={second === !!i} onChange={() => change(!!i)} />
          <span>{l}</span>
        </label>
      ))}
    </fieldset>
  );
}
export function SellerFields({
  children,
  f,
  patch,
  currency,
  timeZone,
  choose,
  advanced,
  toggle,
  invalid,
  names,
}: {
  children: ReactNode;
  f: Fields;
  patch: (v: Partial<Fields>) => void;
  currency: string;
  timeZone: string;
  choose: () => void;
  advanced: boolean;
  toggle: () => void;
  invalid: boolean;
  names: Record<string, string>;
}) {
  const [unit] = useState(() => currencyUnit(currency));
  const error = (bad: boolean, msg: string) => (bad && invalid ? msg : undefined);
  const days = (key: "days" | "window" | "change", label: string) => (
    <Input
      label={label}
      value={f[key]}
      inputMode="numeric"
      onChange={(e) => patch({ [key]: e.target.value })}
      error={error(!day(f[key]), "Укажите положительное целое число дней")}
    />
  );
  return (
    <>
      <Card className="favorite-program">
        {children}
        <Input
          label="Скидка, %"
          inputMode="decimal"
          value={f.rate}
          onChange={(e) => patch({ rate: e.target.value })}
          error={error(
            !draftOf(f, currency).rateBps,
            "Укажите процент больше 0 и не больше 100, до двух знаков после запятой",
          )}
        />
        <Radios
          title="Ассортимент"
          labels={["Все подходящие товары", "Выбранные товары"]}
          second={f.scope === "selected"}
          change={(v) => patch({ scope: v ? "selected" : "all" })}
        />
        {f.scope === "selected" && (
          <>
            <Button full variant="secondary" onClick={choose}>
              Выбрать товары · {f.ids.length}
            </Button>
            {f.ids.map(
              (id) =>
                names[id] && (
                  <p key={id} className="favorite-muted">
                    {names[id]}
                  </p>
                ),
            )}
            {invalid && !f.ids.length && <p role="alert">Выберите хотя бы один товар</p>}
          </>
        )}
      </Card>
      <Card>
        <button
          type="button"
          className="disclosure flex min-h-11 w-full items-center justify-between gap-2 text-left font-semibold"
          aria-expanded={advanced}
          onClick={toggle}
        >
          Дополнительные условия <ChevronDown size={20} className={advanced ? "rotate-180" : ""} />
        </button>
        <p className="favorite-muted">
          {f.start === "immediate" ? "Сразу" : "Со следующего дня"} ·{" "}
          {f.purchases ? "после покупок" : "без предварительных покупок"} · {f.finite ? `${f.days} дн.` : "без срока"} ·
          менять раз в {f.change} дн.
        </p>
        {advanced && (
          <div className="grid gap-5 border-t border-border pt-4">
            <Radios
              title="Начало скидки"
              labels={["Сразу", "Со следующего дня"]}
              second={f.start === "next-day"}
              change={(v) => patch({ start: v ? "next-day" : "immediate" })}
            />
            <Radios
              title="Условие участия"
              labels={["Без предварительных покупок", "После покупок"]}
              second={f.purchases}
              change={(v) => patch({ purchases: v })}
            />
            {f.purchases && (
              <>
                <Input
                  label="Минимальная сумма покупок"
                  unit={unit}
                  inputMode="decimal"
                  value={f.minimum}
                  onChange={(e) => patch({ minimum: e.target.value })}
                  error={error(!parseMinorInput(f.minimum, currency), "Укажите сумму больше 0")}
                />
                {days("window", "За последние … дней")}
                <p className="favorite-muted">
                  Полученные и оплаченные товары после скидок и списания баллов, без доставки и возвратов. Начисленный
                  кэшбэк сумму покупок не уменьшает.
                </p>
              </>
            )}
            <Radios
              title="Срок скидки"
              labels={["Без срока", "На заданное число дней"]}
              second={f.finite}
              change={(v) => patch({ finite: v })}
            />
            {f.finite && days("days", "Срок скидки, дней")}
            {days("change", "Менять товар не чаще одного раза в … дней")}
            <p className="favorite-muted">Время магазина · {zoneLabel(timeZone)}. День смены начинается в 00:00.</p>
          </div>
        )}
      </Card>
    </>
  );
}
