import { useState } from "react";
import { formatMinor, fromBasisPoints, toBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Input } from "../../../ui/Input";
import { Sheet } from "../../../ui/Sheet";
import { type ExampleInput, useExample } from "../seller-api";
import { Feedback } from "./Feedback";
import { Radios } from "./SellerFields";
export function ExampleOffers({
  rate,
  initial,
  save,
  close,
}: {
  rate?: number;
  initial: number;
  save: (value?: number) => void;
  close: () => void;
}) {
  const [personal, setPersonal] = useState(!!rate),
    [text, setText] = useState(String(fromBasisPoints(rate ?? initial)));
  const n = toBasisPoints(text);
  const valid = /^\d+(?:[.,]\d{1,2})?$/u.test(text) && n > 0 && n <= 10000;
  return (
    <Sheet
      open
      title="Доступные предложения"
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <p>Существующий выбор личного предложения сохраняется при выборе любимого товара.</p>
      <Radios
        title="Предложение для примера"
        labels={["Автоматически", "Моё личное предложение"]}
        second={personal}
        change={setPersonal}
      />
      {personal && (
        <Input label="Условная скидка, %" value={text} inputMode="decimal" onChange={(e) => setText(e.target.value)} />
      )}
      <Button full disabled={personal && !valid} onClick={() => save(personal ? n : undefined)}>
        Готово
      </Button>
    </Sheet>
  );
}
type Sample = NonNullable<ReturnType<typeof useExample>["data"]>;
export function CompareExample({
  store,
  account,
  input,
  base,
  apply,
  close,
}: {
  store: string;
  account: string;
  input: ExampleInput;
  base: Sample;
  apply: () => void;
  close: () => void;
}) {
  const alt = useExample(store, account, {
    ...input,
    cashback: {
      balanceMinor: input.cashback?.balanceMinor ?? 0,
      amountMinor: null,
      spend: true,
      withoutDiscounts: true,
    },
  });
  const money = (n: number) => formatMinor(n, base.currency);
  return (
    <Sheet
      open
      title="Сравнить варианты"
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <div className="grid gap-3">
        {alt.error ? (
          <Feedback error={alt.error} retry={() => void alt.refetch()} />
        ) : alt.data ? (
          <>
            <p>Обычный вариант · {money(base.totalMinor)}</p>
            <p>Без товарных скидок, с кэшбэком · {money(alt.data.totalMinor)}</p>
            <p>
              Списание {money(alt.data.quote?.spendMinor ?? 0)} · начисление {money(alt.data.quote?.earnMinor ?? 0)}
            </p>
            {(base.deliveryMinor === null || alt.data.deliveryMinor === null) && <p>Доставка уточняется</p>}
            <p>Будут сняты скидки</p>
            <ul>
              {[
                ...new Set([
                  ...base.cart.adjustments.filter((a) => a.kind !== "cashback").map((a) => a.label),
                  ...base.cart.lines
                    .filter((l) => l.oldPriceMinor && l.oldPriceMinor > l.priceMinor)
                    .map((l) => "Цена по акции · " + l.name),
                ]),
              ].map((label) => (
                <li key={label}>{label}</li>
              ))}
            </ul>
            <Button full disabled={!alt.data.quote?.spendMinor || alt.isFetching} onClick={apply}>
              Выбрать без скидок
            </Button>
          </>
        ) : (
          <p aria-busy="true">Проверяем расчёт…</p>
        )}
        <Button full variant="secondary" onClick={close}>
          Оставить обычный вариант
        </Button>
      </div>
    </Sheet>
  );
}

export function ExampleCode({
  code,
  setCode,
  close,
}: {
  code: string;
  setCode: (text: string) => void;
  close: () => void;
}) {
  return (
    <Sheet
      open
      title="Промокод или сертификат"
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <Input label="Код" value={code} onChange={(e) => setCode(e.target.value)} />
      <Button full onClick={close}>
        Готово
      </Button>
    </Sheet>
  );
}
