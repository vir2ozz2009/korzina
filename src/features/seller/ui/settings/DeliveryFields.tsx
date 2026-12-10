import { Select } from "../../../../ui/Select";
import type { ReceivingSettingsData } from "../../settings-api";
import { TariffFields } from "./TariffFields";

type Delivery = NonNullable<ReceivingSettingsData["delivery"]>;
export function DeliveryFields({
  value,
  currency,
  disabled,
  change,
}: {
  store: string;
  value: Delivery;
  maps: boolean;
  currency: string;
  disabled: boolean;
  change: (value: Delivery) => void;
}) {
  if (value.mode !== "text") return null;
  return (
    <>
      <p className="text-meta text-muted-foreground">Одна цена доставки для любого адреса</p>
      <TariffFields tariff={value.tariff} currency={currency} setTariff={(tariff) => change({ ...value, tariff })} />
      <Select
        label="Кому платят за доставку"
        value={value.payee}
        disabled={disabled}
        options={[
          { value: "shop", label: "Магазину" },
          { value: "courier", label: "Курьеру" },
        ]}
        onChange={(payee) => change({ ...value, payee: payee === "courier" ? "courier" : "shop" })}
      />
    </>
  );
}
