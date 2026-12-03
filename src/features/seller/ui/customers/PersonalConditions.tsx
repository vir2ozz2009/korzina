import { type Dispatch, type SetStateAction, useState } from "react";
import { currencyUnit } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Input } from "../../../../ui/Input";
import { PersonalScope } from "./PersonalScope";

type Scope = "all" | "products" | "variants" | "categories";
type Catalog = {
  variants: { id: string; name: string; productId: string; productName: string }[];
  categories: { id: string; name: string }[];
};
export function PersonalConditions({
  currency,
  minimum,
  setMinimum,
  cap,
  setCap,
  discountType,
  scope,
  setScope,
  ids,
  setIds,
  catalog,
}: {
  currency?: string;
  minimum: string;
  setMinimum: (value: string) => void;
  cap: string;
  setCap: (value: string) => void;
  discountType: "percent" | "fixed";
  scope: Scope;
  setScope: Dispatch<SetStateAction<Scope>>;
  ids: string[];
  setIds: Dispatch<SetStateAction<string[]>>;
  catalog?: Catalog;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-3">
      <Button variant="secondary" full onClick={() => setOpen((value) => !value)}>
        {open ? "Скрыть дополнительные условия" : "Дополнительно"}
      </Button>
      {open && (
        <Card>
          <Input
            label="Минимальная сумма подходящих товаров"
            hint="По текущей цене, включая товары со скидкой"
            inputMode="decimal"
            unit={currency ? currencyUnit(currency) : ""}
            value={minimum}
            onChange={(event) => setMinimum(event.target.value)}
          />
          {discountType === "percent" && (
            <Input
              label="Максимальная сумма скидки"
              inputMode="decimal"
              unit={currency ? currencyUnit(currency) : ""}
              value={cap}
              onChange={(event) => setCap(event.target.value)}
            />
          )}
          <PersonalScope {...{ scope, setScope, ids, setIds, catalog }} />
        </Card>
      )}
    </div>
  );
}
