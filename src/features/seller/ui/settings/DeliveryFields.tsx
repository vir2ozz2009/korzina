import { formatMinor } from "../../../../shared/money";
import { Card } from "../../../../ui/Card";
import { Checkbox } from "../../../../ui/Checkbox";
import { Radio } from "../../../../ui/Radio";
import type { ReceivingSettingsData } from "../../settings-api";
import { MoneyField } from "./MoneyField";

type Delivery = NonNullable<ReceivingSettingsData["delivery"]>;
export function DeliveryFields({
  value,
  currency,
  disabled,
  change,
  apartment,
  setApartment,
}: {
  store: string;
  value: Delivery;
  maps: boolean;
  currency: string;
  disabled: boolean;
  change: (value: Delivery) => void;
  apartment: boolean;
  setApartment: (value: boolean) => void;
}) {
  if (value.mode !== "text") return null;
  return (
    <>
      <h2 className="text-title-3">Цена доставки</h2>
      {(
        [
          ["free", "Бесплатно"],
          ["fixed", "Фиксированная цена"],
          ["after_order", "Согласуем после заказа"],
        ] as const
      ).map(([kind, label]) => (
        <Radio
          key={kind}
          name="delivery-tariff"
          label={label}
          disabled={disabled}
          checked={value.tariff.kind === kind}
          onChange={() => change({ ...value, tariff: kind === "fixed" ? { kind, feeMinor: 100 } : { kind } })}
        />
      ))}
      {value.tariff.kind === "fixed" && (
        <MoneyField
          label="Сумма"
          min={1}
          amount={value.tariff.feeMinor}
          currency={currency}
          unit={
            new Intl.NumberFormat("ru-RU", { style: "currency", currency })
              .formatToParts(0)
              .find((part) => part.type === "currency")?.value
          }
          change={(feeMinor) => change({ ...value, tariff: { kind: "fixed", feeMinor } })}
        />
      )}
      <h2 className="text-title-3">Кому платят за доставку</h2>
      <div className="c34-choices">
        {(
          [
            ["shop", "Магазину"],
            ["courier", "Курьеру"],
          ] as const
        ).map(([payee, label]) => (
          <button
            type="button"
            key={payee}
            disabled={disabled}
            className={value.payee === payee ? "selected" : ""}
            aria-pressed={value.payee === payee}
            onClick={() => change({ ...value, payee })}
          >
            {label}
          </button>
        ))}
      </div>
      <Checkbox
        label="Квартира обязательна"
        checked={apartment}
        disabled={disabled}
        onChange={(event) => setApartment(event.target.checked)}
      />
      <p className="text-small text-muted-foreground">Покупатель увидит:</p>
      <Card className="c34-preview">
        <div className="c34-money text-meta">
          <span>Доставка</span>
          <strong>
            {value.tariff.kind === "free"
              ? "Бесплатно"
              : value.tariff.kind === "after_order"
                ? "Согласуем после заказа"
                : formatMinor(Number.isSafeInteger(value.tariff.feeMinor) ? value.tariff.feeMinor : 0, currency)}
          </strong>
        </div>
        <p className="text-small">{value.payee === "courier" ? "Курьеру" : "Магазину"}</p>
      </Card>
    </>
  );
}
