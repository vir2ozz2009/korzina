import type { CashbackQuote } from "../../../shared/contracts/cashback";
import { formatMinor, fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Switch } from "../../../ui/Switch";
import { CashbackMark } from "./CashbackMark";

export function CashbackSection({
  quote,
  currency,
  onToggle,
  onEdit,
  onCompare,
  favoriteApplied = false,
  onRestore,
  onConfirm,
  pending = false,
  sellerExample = false,
  compact = false,
}: {
  quote: CashbackQuote;
  currency: string;
  onToggle: (checked: boolean) => void;
  onEdit: () => void;
  favoriteApplied?: boolean;
  onCompare?: () => void;
  onRestore?: () => void;
  onConfirm?: () => void;
  pending?: boolean;
  sellerExample?: boolean;
  compact?: boolean;
}) {
  const caption = "text-caption font-normal leading-4.5 text-muted-foreground";
  const money = (value: number) => formatMinor(value, currency);
  const hasBalance = quote.availableMinor > 0;
  const zero = !hasBalance && quote.status === "active";
  const mark = <CashbackMark className="size-7.5 bg-card! p-0.75! text-primary-strong!" />;
  const spending = hasBalance && (quote.spendMinor > 0 || quote.requestedMinor !== null);
  const limited = quote.maximumMinor > 0 && quote.maximumMinor < Math.min(quote.availableMinor, quote.eligibleMinor);
  if (zero && !sellerExample && !quote.needsConfirmation) return null;
  if (compact && quote.status === "active" && quote.maximumMinor > 0 && !quote.needsConfirmation && !favoriteApplied)
    return (
      <section aria-label="Кэшбэк">
        <Switch
          label={`Списать ${money(spending ? quote.spendMinor : quote.maximumMinor)} кэшбэка`}
          checked={spending}
          disabled={pending || quote.maximumMinor === 0}
          onChange={(event) => onToggle(event.target.checked)}
        />
        {spending && (
          <Button variant="ghost" onClick={onEdit} disabled={pending}>
            Изменить сумму
          </Button>
        )}
      </section>
    );
  return (
    <section
      aria-label="Кэшбэк"
      className="cart-cashback -mx-1 min-w-0 rounded-md bg-primary-soft p-3 [&>label]:min-h-10"
    >
      {!zero && (
        <h2 className="mb-2 flex items-center gap-2 text-body-lg font-bold">
          {mark}
          Кэшбэк
        </h2>
      )}
      {quote.status !== "active" ? (
        <p className={caption}>
          {quote.status === "paused" ? "Программа на паузе. Ваш кэшбэк сохранён" : "Программа ещё не опубликована"}
        </p>
      ) : zero ? (
        sellerExample ? (
          <div className="cashback-accrual flex min-w-0 items-start gap-2.5">
            {mark}
            <div className="grid min-w-0 gap-1.5">
              <p className="cashback-accrual-title text-label font-semibold leading-5 text-primary-strong">
                +{money(quote.earnMinor)} кэшбэком за этот заказ
              </p>
              <p className={caption}>Начислим после получения — потратите в следующих заказах</p>
            </div>
          </div>
        ) : null
      ) : (
        <>
          {hasBalance ? (
            <>
              <Switch
                label={`Списать ${money(spending ? quote.spendMinor : quote.maximumMinor)}`}
                checked={spending}
                disabled={pending || (!spending && quote.maximumMinor === 0)}
                onChange={(event) => onToggle(event.target.checked)}
              />
              <div className="flex min-h-6 items-center justify-between gap-2 text-caption font-normal leading-4.5 text-muted-foreground [&>span]:min-w-0">
                <span>На балансе {money(quote.availableMinor)}</span>
                {spending && (
                  <button
                    type="button"
                    className="min-h-9 shrink-0 text-right text-caption font-normal text-primary-strong disabled:opacity-40"
                    disabled={pending}
                    onClick={onEdit}
                  >
                    Изменить сумму
                  </button>
                )}
              </div>
            </>
          ) : (
            <p className={caption}>Пока нет кэшбэка для списания</p>
          )}
          <div className="mt-2.5 grid gap-0.75 border-t border-border pt-2.5 text-label font-normal leading-5">
            {spending && (
              <>
                <p className="font-semibold">На товары без скидки</p>
                {!sellerExample && <p className={caption}>Спишем {money(quote.spendMinor)}</p>}
                <p className={caption}>
                  {sellerExample ? "При списании кэшбэк не начисляется" : "За этот заказ кэшбэк не начислим"}
                </p>
              </>
            )}
            {sellerExample && !spending && (
              <>
                <p className="font-semibold">Начислим {money(quote.earnMinor)}</p>
                <p className={caption}>После получения и полной оплаты заказа</p>
              </>
            )}
            {hasBalance && quote.eligibleMinor === 0 && (
              <p className={caption}>Кэшбэк можно списать только на товары без применённых скидок</p>
            )}
            {limited && (
              <p className={caption}>Лимит программы: {fromBasisPoints(quote.limitBps)}% от подходящих товаров.</p>
            )}
          </div>
          {onCompare &&
            !quote.withoutDiscounts &&
            (quote.eligibleMinor === 0 || favoriteApplied) &&
            quote.availableMinor > 0 && (
              <Button full variant="secondary" disabled={pending} onClick={onCompare}>
                Посмотреть вариант с кэшбэком
              </Button>
            )}
          {hasBalance && quote.withoutDiscounts && onRestore && (
            <Button full variant="secondary" disabled={pending} onClick={onRestore}>
              Вернуть обычный вариант
            </Button>
          )}
        </>
      )}
      {quote.needsConfirmation && (
        <div role="status" className="space-y-2">
          <p>Условия изменились. Проверьте расчёт</p>
          {onConfirm && (
            <Button full loading={pending} onClick={onConfirm}>
              {quote.status === "active" ? "Принять расчёт" : "Принять расчёт без кэшбэка"}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
