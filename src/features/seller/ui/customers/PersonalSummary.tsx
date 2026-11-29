import { currencyUnit } from "../../../../shared/money";
import { Card } from "../../../../ui/Card";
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
  timeZone,
  ids,
  catalog,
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
  timeZone?: string;
  ids: string[];
  catalog?: {
    variants: { id: string; name: string; productId: string; productName: string }[];
    categories: { id: string; name: string }[];
  };
}) {
  const labels = ids.map((id) => {
    const variant = catalog?.variants.find((item) => item.id === id);
    return (
      catalog?.categories.find((item) => item.id === id)?.name ??
      catalog?.variants.find((item) => item.productId === id)?.productName ??
      (variant ? `${variant.productName} · ${variant.name}` : "Товар недоступен")
    );
  });
  const unit = currency ? currencyUnit(currency) : "";
  const rows = [
    ["Получатель", name],
    ["Как применяется", kind === "automatic" ? "Автоматически" : "По промокоду"],
    ["Применений", goal === "next" ? "Один раз" : "На каждый заказ"],
    ["До", throughDate ? `${throughDate} включительно` : "Без срока"],
    ["Товары", scope === "all" ? "Все товары без скидки" : labels.slice(0, 3).join(", ") || "Не выбраны"],
    ["Минимум", minimum && Number(minimum.replace(",", ".")) > 0 ? `${minimum} ${unit}` : "Без минимума"],
    ...(cap && discountType === "percent" ? [["Максимум", `${cap} ${unit}`]] : []),
  ];
  return (
    <Card>
      <h2 className="text-title-3">Сводка</h2>
      <p className="text-title-2">
        {value ? `−${value}${discountType === "percent" ? "%" : ` ${unit}`}` : "Размер не указан"}
      </p>
      <dl className="space-y-1">
        {rows.map(([label, text]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt>{label}</dt>
            <dd className="min-w-0 text-right wrap-anywhere font-medium">{text}</dd>
          </div>
        ))}
      </dl>
      {labels.length > 3 && (
        <details>
          <summary>Ещё {labels.length - 3}</summary>
          <p>{labels.slice(3).join(", ")}</p>
        </details>
      )}
      <p className="text-small text-muted-foreground">По времени магазина ({timeZone ?? "Asia/Ho_Chi_Minh"})</p>
      {discountType === "percent" && Number(value.replace(",", ".")) === 100 && <p>Бесплатные подходящие товары</p>}
    </Card>
  );
}
