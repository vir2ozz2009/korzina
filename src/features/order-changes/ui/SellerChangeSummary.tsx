import type { CompositionSummary } from "../../../shared/contracts/order-changes";
import { shopDateTime } from "../../../shared/datetime";
import { Card } from "../../../ui/Card";
import { StatusPill } from "../../../ui/StatusPill";
import { BuyerChangeSummary } from "./BuyerChangeSummary";
import { ChangeAmount } from "./ChangeTotals";

export function SellerChangeSummary({
  change,
  timeZone,
  money = true,
}: {
  change: CompositionSummary;
  timeZone: string;
  money?: boolean;
}) {
  if (change.by === "buyer") return <BuyerChangeSummary change={change} timeZone={timeZone} money={money} />;
  const count = change.lines.filter(({ status }) => status === "pending").length;
  return (
    <Card className="r6-card r6-wait stack">
      <h2 className="text-title-3">Изменения</h2>
      {!!count && change.expiresAt && (
        <>
          <p className="text-label">
            Ждём ответа на {count} · до {shopDateTime(change.expiresAt, timeZone).time}
          </p>
          <p>Собирайте остальное. Передать заказ можно после ответа.</p>
        </>
      )}
      {change.lines.map((line) => (
        <div key={line.id} className="flex flex-wrap items-center justify-between gap-1 border-t border-border py-2">
          <div>
            <p className="text-label">{line.before?.name ?? line.after?.name}</p>
            {line.status === "declined" ? null : line.kind === "decrease" ? (
              <p>
                Есть {line.after?.quantity} из {line.before?.quantity}
              </p>
            ) : line.kind === "remove" ? (
              <p>Нет в наличии — убрали</p>
            ) : line.status === "pending" ? (
              <p>Замена: {line.after?.name}</p>
            ) : line.status === "accepted" ? (
              <p>Замена: {line.after?.name} · согласен ✓</p>
            ) : (
              <p>{line.status === "expired" ? "Срок ответа истёк" : "Предложение закрыто"}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-1" role={line.status === "applied" ? undefined : "status"}>
            {line.status === "declined" && <StatusPill>Отказался</StatusPill>}
            {money && (
              <ChangeAmount
                delta={line.deltaMinor}
                currency={change.totals.currency}
                pending={line.status === "pending"}
              />
            )}
          </div>
        </div>
      ))}
    </Card>
  );
}
