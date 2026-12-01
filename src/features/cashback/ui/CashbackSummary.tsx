import type { OrderStage } from "../../../shared/contracts/buyer-order";
import type { CashbackSnapshot } from "../../../shared/contracts/cashback";
import { formatMinor } from "../../../shared/money";
import { CashbackMark } from "./CashbackMark";

export function CashbackSummary({
  cashback,
  currency,
  stage,
  paid = false,
  done = false,
}: {
  cashback: CashbackSnapshot;
  currency: string;
  stage?: OrderStage;
  paid?: boolean;
  done?: boolean;
}) {
  const money = (value: number) => formatMinor(value, currency);
  return (
    <section aria-label="Кэшбэк заказа" className="space-y-2 border-t border-border pt-3">
      <div className="flex items-center gap-2 text-label">
        <CashbackMark className="size-6" />
        <h2>Кэшбэк</h2>
      </div>
      {cashback.spendMinor > 0 ? (
        <>
          <p>{done ? `Выбрано к списанию ${money(cashback.spendMinor)}` : `Спишем ${money(cashback.spendMinor)}`}</p>
          {!!cashback.reservedMinor && <p>Зарезервировано {money(cashback.reservedMinor)}</p>}
          {!!cashback.spentMinor && <p>Списано {money(cashback.spentMinor)}</p>}
          {!!cashback.restoredMinor && <p>Кэшбэк восстановлен {money(cashback.restoredMinor)}</p>}
          {stage === "cancelled" && !cashback.spentMinor && !cashback.reservedMinor && <p>Резерв кэшбэка освобождён</p>}
          <p className="text-small text-muted-foreground">При списании кэшбэк не начисляется</p>
        </>
      ) : stage === "cancelled" ? (
        <p>Начисления не будет</p>
      ) : (
        <>
          <p>
            {cashback.creditedMinor !== undefined && cashback.creditedMinor > 0
              ? `Начислено ${money(cashback.creditedMinor)}`
              : `Начислим ${money(cashback.earnMinor)}`}
          </p>
          {!cashback.creditedMinor && (
            <p className="text-small text-muted-foreground">
              {stage && stage !== "completed"
                ? "После получения и полной оплаты заказа"
                : !paid && done
                  ? "Ожидаем полную оплату заказа"
                  : "После получения и полной оплаты заказа"}
            </p>
          )}
          {!!cashback.correctionMinor && (
            <p>Будущая корректировка {money(cashback.correctionMinor)} после возврата товаров</p>
          )}
        </>
      )}
    </section>
  );
}
