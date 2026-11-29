import { currencyUnit } from "../../../../shared/money";
export function PersonalSummary({
  name,
  goal,
  kind,
  value,
  discountType,
  currency,
  scope,
  minimum,
  cap,
  throughDate,
}: {
  name: string;
  goal: "next" | "permanent";
  kind: "automatic" | "code";
  value: string;
  discountType: "percent" | "fixed";
  currency?: string;
  scope: string;
  minimum: string;
  cap: string;
  throughDate: string | null;
}) {
  return (
    <div className="space-y-1">
      <p className="text-label">Проверьте условия</p>
      <p>
        {name} · {value || "размер не указан"}
        {value && (discountType === "percent" ? "%" : ` ${currency ? currencyUnit(currency) : ""}`)} ·{" "}
        {goal === "next" ? "один раз" : "каждый заказ"}
      </p>
      <p>
        {scope === "all" ? "Все товары без скидки" : "Выбранные товары"} ·{" "}
        {minimum ? `от ${minimum}` : "без минимальной суммы"}
        {cap && discountType === "percent" ? ` · максимум ${cap}` : ""}
      </p>
      <p>
        {throughDate ? `По ${throughDate} включительно` : "Без срока"} ·{" "}
        {kind === "automatic" ? "автоматически" : "по промокоду"}
      </p>
    </div>
  );
}
