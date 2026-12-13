import { Coins } from "lucide-react";
import type { OrderStage } from "../../../shared/contracts/buyer-order";
import type { CashbackSnapshot } from "../../../shared/contracts/cashback";
import { formatMinor } from "../../../shared/money";

export function BuyerCashbackSummary({
  cashback,
  currency,
  stage,
  compact = false,
  prefix,
}: {
  cashback: Pick<
    CashbackSnapshot,
    "spendMinor" | "earnMinor" | "reservedMinor" | "spentMinor" | "restoredMinor" | "creditedMinor" | "correctionMinor"
  >;
  currency: string;
  stage?: OrderStage;
  compact?: boolean;
  prefix?: string;
}) {
  const money = (value: number) => formatMinor(value, currency);
  const descriptions: string[] = [];
  if (cashback.spendMinor > 0) {
    descriptions.push(`Спишем ${money(cashback.spendMinor)}`);
    if (cashback.reservedMinor) descriptions.push(`Зарезервировано ${money(cashback.reservedMinor)}`);
    if (cashback.spentMinor) descriptions.push(`Списано ${money(cashback.spentMinor)}`);
    if (cashback.restoredMinor) descriptions.push(`Кэшбэк восстановлен ${money(cashback.restoredMinor)}`);
    if (stage === "cancelled" && !cashback.spentMinor && !cashback.reservedMinor)
      descriptions.push("Резерв кэшбэка освобождён");
    descriptions.push("За этот заказ кэшбэк не начислим");
  } else if (stage === "cancelled") {
    if (cashback.earnMinor) descriptions.push("Начисления не будет");
  } else if (cashback.creditedMinor) {
    descriptions.push(`Кэшбэк начислен ${money(cashback.creditedMinor)}`);
  } else if (cashback.earnMinor) {
    descriptions.push(`Кэшбэк за заказ +${money(cashback.earnMinor)}`);
  }
  if (cashback.correctionMinor) descriptions.push(`Вычтем ${money(cashback.correctionMinor)} из следующих начислений`);
  if (!descriptions.length) return prefix ? <span>{prefix}</span> : null;
  if (compact)
    return (
      <section aria-label="Кэшбэк заказа" className="r5-cashback-summary">
        <p>{[prefix, ...descriptions].filter(Boolean).join(" · ")}</p>
      </section>
    );
  return (
    <section
      aria-label="Кэшбэк заказа"
      className="r1-cash-preview flex min-w-0 items-start gap-2.5 text-caption text-muted-foreground"
    >
      <Coins size={22} className="shrink-0 -scale-x-100 text-primary-text" aria-hidden />
      <div>
        {descriptions.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </section>
  );
}
