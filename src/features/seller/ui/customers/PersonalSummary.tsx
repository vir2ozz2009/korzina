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
      <p className="text-title-2">
        {value
          ? `−${value}${discountType === "percent" ? "%" : ` ${currency ? currencyUnit(currency) : ""}`}`
          : "Размер не указан"}
      </p>
      <p>{name}</p>
      <dl className="space-y-1">
        <div>
          <dt>Как применяется</dt>
          <dd>{kind === "automatic" ? "Автоматически" : "По промокоду"}</dd>
        </div>
        <div>
          <dt>Применений</dt>
          <dd>{goal === "next" ? "Один раз" : "Каждый заказ"}</dd>
        </div>
        <div>
          <dt>До</dt>
          <dd>{throughDate ? `${throughDate} включительно` : "Без срока"}</dd>
        </div>
        <div>
          <dt>Товары</dt>
          <dd>{scope === "all" ? "Все товары без скидки" : "Выбранные товары"}</dd>
        </div>
        <div>
          <dt>Минимум</dt>
          <dd>{minimum ? `От ${minimum}` : "Без минимума"}</dd>
        </div>
        {cap && discountType === "percent" && (
          <div>
            <dt>Максимум</dt>
            <dd>{cap}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}
