import { useEffect, useRef, useState } from "react";
import type { Cart } from "../../../shared/contracts/cart";
import type { CashbackSelection } from "../../../shared/contracts/cashback";
import { errorKind } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Sheet } from "../../../ui/Sheet";
import { useCashbackCart } from "../api";
import { type CashbackAttempt, readCashbackAttempt, storeCashbackAttempt } from "../session";
import { CashbackAmountSheet } from "./CashbackAmountSheet";
import { CashbackRules } from "./CashbackRules";
import { CashbackSection } from "./CashbackSection";

export function CartCashback({
  cart,
  disabled = false,
  onUnresolvedChange,
}: {
  cart: Cart;
  disabled?: boolean;
  onUnresolvedChange?: (unresolved: boolean) => void;
}) {
  const mutation = useCashbackCart();
  const [sheet, setSheet] = useState<"amount" | "compare">();
  const trigger = useRef<HTMLElement | null>(null);
  const [attempt, setAttempt] = useState(readCashbackAttempt);
  useEffect(() => {
    onUnresolvedChange?.(!!attempt);
  }, [attempt, onUnresolvedChange]);
  const quote = cart.cashback;
  const currency = cart.currency;
  const close = () => {
    if (!mutation.isPending) {
      setSheet(undefined);
      mutation.reset();
    }
  };
  function check(current: CashbackAttempt) {
    mutation.mutate(current, {
      onSuccess: () => {
        storeCashbackAttempt();
        setAttempt(undefined);
        setSheet(undefined);
      },
      onError: (error) => {
        if (errorKind(error) !== "retry") {
          storeCashbackAttempt();
          setAttempt(undefined);
        }
      },
    });
  }
  const open = (next: "amount" | "compare") => {
    trigger.current = document.activeElement as HTMLElement;
    mutation.reset();
    setSheet(next);
  };
  const send = (selection: CashbackSelection, confirmCashback = false) => {
    if (attempt) return;
    const input = { cashback: selection, expectedRevision: cart.revision, ...(confirmCashback && { confirmCashback }) };
    const current = { input, key: crypto.randomUUID() };
    storeCashbackAttempt(current);
    setAttempt(current);
    check(current);
  };
  if (cart.cashbackUnavailable)
    return (
      <div className="space-y-2">
        <p className="text-caption text-muted-foreground">Кэшбэк сейчас недоступен</p>
        <Button
          disabled={disabled || mutation.isPending}
          onClick={() =>
            attempt ? check(attempt) : send({ mode: "earn", amountMinor: null, withoutDiscounts: false })
          }
        >
          {attempt ? "Проверить результат" : "Не списывать кэшбэк"}
        </Button>
        {mutation.error && <p role="alert">{mutation.error.message}</p>}
      </div>
    );
  if (!quote || !currency) return null;
  const selection = (amountMinor = quote.spendMinor): CashbackSelection => ({
    mode: "spend",
    amountMinor,
    withoutDiscounts: quote.withoutDiscounts,
  });
  const comparison = mutation.data?.cashbackAlternative;
  const error = mutation.error?.message;
  return (
    <div className="space-y-3">
      <CashbackSection
        compact
        quote={quote}
        favoriteApplied={cart.adjustments.some((part) => part.kind === "favorite_product")}
        currency={currency}
        pending={disabled || mutation.isPending || !!attempt}
        onToggle={(checked) =>
          send(
            checked
              ? { mode: "spend", amountMinor: null, withoutDiscounts: quote.withoutDiscounts }
              : { mode: "earn", amountMinor: null, withoutDiscounts: false },
          )
        }
        onEdit={() => open("amount")}
        onCompare={() => {
          open("compare");
          mutation.mutate({
            input: { cashbackCompare: true, expectedRevision: cart.revision },
            key: crypto.randomUUID(),
          });
        }}
        onRestore={() => send({ mode: "earn", amountMinor: null, withoutDiscounts: false })}
        onConfirm={() =>
          send(
            quote.spendMinor > 0
              ? selection()
              : {
                  mode: "earn",
                  amountMinor: null,
                  withoutDiscounts: quote.status === "active" && quote.withoutDiscounts,
                },
            true,
          )
        }
      />
      {sheet && <CashbackRules />}
      {attempt && !mutation.isPending && (
        <div role="status" className="space-y-2">
          <p>Не удалось подтвердить результат.</p>
          <Button full onClick={() => check(attempt)}>
            Проверить
          </Button>
        </div>
      )}
      {!sheet && error && <p role="alert">{error}</p>}
      {sheet === "amount" && (
        <CashbackAmountSheet
          open
          quote={quote}
          currency={currency}
          onClose={close}
          returnFocus={trigger}
          pending={mutation.isPending}
          error={error}
          onCheck={attempt ? () => check(attempt) : undefined}
          onSave={(amount) => send(selection(amount))}
        />
      )}
      {sheet === "compare" && (
        <Sheet
          open
          title="Сравнить варианты"
          returnFocus={trigger}
          onOpenChange={(next) => {
            if (!next) close();
          }}
        >
          <div className="space-y-3">
            {mutation.isPending && <p role="status">Проверяем расчёт…</p>}
            {comparison && (
              <>
                <p>Обычный вариант · {formatMinor(comparison.beforeMinor, currency)}</p>
                <p>Без товарных скидок, с кэшбэком · {formatMinor(comparison.afterMinor, currency)}</p>
                {comparison.deliveryUnknown && <p>Доставка уточняется</p>}
                {comparison.cart.cashback && (
                  <>
                    <p>Списание {formatMinor(comparison.cart.cashback.spendMinor, currency)}</p>
                    <p>Начисление {formatMinor(comparison.cart.cashback.earnMinor, currency)}</p>
                  </>
                )}
                <p className="text-label">Будут сняты скидки</p>
                <ul className="list-inside list-disc">
                  {[...new Set(comparison.removedDiscounts)].map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
                <Button
                  full
                  loading={mutation.isPending}
                  onClick={() =>
                    send(
                      {
                        mode: "spend",
                        amountMinor: comparison.cart.cashback?.spendMinor ?? null,
                        withoutDiscounts: true,
                      },
                      true,
                    )
                  }
                >
                  Выбрать этот вариант
                </Button>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <Button full variant="secondary" disabled={mutation.isPending} onClick={close}>
              Оставить обычный вариант
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
