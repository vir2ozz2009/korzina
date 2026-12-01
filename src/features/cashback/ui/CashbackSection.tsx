import type { CashbackQuote } from "../../../shared/contracts/cashback";
import { formatMinor, fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Divider } from "../../../ui/Divider";
import { Switch } from "../../../ui/Switch";
import { CashbackMark } from "./CashbackMark";

export function CashbackSection({
  quote,
  currency,
  onToggle,
  onEdit,
  onCompare,
  onRestore,
  onConfirm,
  pending = false,
}: {
  quote: CashbackQuote;
  currency: string;
  onToggle: (checked: boolean) => void;
  onEdit: () => void;
  onCompare?: () => void;
  onRestore?: () => void;
  onConfirm?: () => void;
  pending?: boolean;
}) {
  const money = (value: number) => formatMinor(value, currency);
  const spending = quote.spendMinor > 0 || quote.requestedMinor !== null;
  return (
    <section aria-label="Кэшбэк" className="space-y-3">
      <div className="flex items-center gap-2 text-title-3">
        <CashbackMark />
        <h2>Кэшбэк</h2>
      </div>
      {quote.status !== "active" ? (
        <p className="text-small text-muted-foreground">
          {quote.status === "paused" ? "Программа на паузе. Ваш кэшбэк сохранён" : "Программа ещё не опубликована"}
        </p>
      ) : (
        <>
          <Switch
            label={`Списать ${money(spending ? quote.spendMinor : quote.maximumMinor)}`}
            checked={spending}
            disabled={pending || (!spending && quote.maximumMinor === 0)}
            onChange={(event) => onToggle(event.target.checked)}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-small">
            <p className="text-muted-foreground">На балансе {money(quote.availableMinor)}</p>
            {spending && (
              <Button variant="ghost" disabled={pending} onClick={onEdit}>
                Изменить сумму
              </Button>
            )}
          </div>
          <Divider />
          {spending ? (
            <>
              <p className="text-label">На товары без скидки</p>
              <p className="text-small text-muted-foreground">При списании кэшбэк не начисляется</p>
            </>
          ) : (
            <>
              <p className="text-label text-primary-text">Начислим {money(quote.earnMinor)}</p>
              <p className="text-small text-muted-foreground">После получения и полной оплаты заказа</p>
            </>
          )}
          {quote.availableMinor === 0 && (
            <p className="text-small text-muted-foreground">Пока нет кэшбэка для списания</p>
          )}
          {quote.eligibleMinor === 0 && (
            <p className="text-small text-muted-foreground">
              Кэшбэк можно списать только на товары без применённых скидок
            </p>
          )}
          <p className="text-small text-muted-foreground">
            Лимит программы: {fromBasisPoints(quote.limitBps)}% от подходящих товаров.
          </p>
          {onCompare && !quote.withoutDiscounts && quote.eligibleMinor === 0 && quote.availableMinor > 0 && (
            <Button full variant="secondary" disabled={pending} onClick={onCompare}>
              Посмотреть вариант с кэшбэком
            </Button>
          )}
          {quote.withoutDiscounts && onRestore && (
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
