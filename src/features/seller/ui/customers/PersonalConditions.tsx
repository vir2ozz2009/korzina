import type { Dispatch, SetStateAction } from "react";
import { currencyUnit } from "../../../../shared/money";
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
  return (
    <details>
      <summary className="min-h-11">Дополнительно</summary>
      <div className="space-y-3">
        <Input
          label="Минимальная сумма"
          inputMode="decimal"
          unit={currency ? currencyUnit(currency) : ""}
          value={minimum}
          onChange={(event) => setMinimum(event.target.value)}
        />
        {discountType === "percent" && (
          <Input
            label="Максимальная скидка"
            inputMode="decimal"
            unit={currency ? currencyUnit(currency) : ""}
            value={cap}
            onChange={(event) => setCap(event.target.value)}
          />
        )}
        <PersonalScope {...{ scope, setScope, ids, setIds, catalog }} />
      </div>
    </details>
  );
}
