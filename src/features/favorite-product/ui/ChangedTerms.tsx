import type { FavoriteProductTerms } from "../../../shared/contracts/favorite-product";
import { formatMinor, fromBasisPoints } from "../../../shared/money";
import { Card } from "../../../ui/Card";
import { Row, shortStart } from "./Conditions";
export function ChangedTerms({
  before,
  after,
  currency,
  names = {},
}: {
  before: FavoriteProductTerms;
  after: FavoriteProductTerms;
  currency: string;
  names?: Record<string, string>;
}) {
  const valuesOf = (t: FavoriteProductTerms) => [
    fromBasisPoints(t.rateBps) + "%",
    t.assortment.mode === "all"
      ? "Все подходящие товары"
      : t.assortment.productIds.map((id) => names[id] ?? id).join(", "),
    shortStart(t),
    t.threshold
      ? "Покупки от " + formatMinor(t.threshold.amountMinor, currency) + " за " + t.threshold.windowDays + " дн."
      : "Без предварительных покупок",
    t.durationDays ? t.durationDays + " дн." : "Без срока",
    "Раз в " + t.changeDays + " дн.",
  ];
  const old = valuesOf(before),
    next = valuesOf(after);
  const removed =
    after.assortment.mode === "selected" &&
    (before.assortment.mode === "all" ||
      before.assortment.productIds.some(
        (id) => after.assortment.mode === "selected" && !after.assortment.productIds.includes(id),
      ));
  return (
    <Card>
      <h3 className="text-title-3">Было → станет</h3>
      {["Скидка", "Ассортимент", "Начало", "Условие участия", "Срок скидки", "Можно менять"].map((key, i) => (
        <Row key={key} name={key} value={old[i] === next[i] ? next[i] : old[i] + " → " + next[i]} />
      ))}
      {removed && (
        <p className="favorite-muted">Исключённые товары сразу потеряют скидку. Покупатели смогут выбрать замену.</p>
      )}
      <p className="favorite-muted">
        Начало, условие участия, срок и смена применятся при следующем подтверждении покупателя. Уже обещанные даты
        сохранятся.
      </p>
    </Card>
  );
}
