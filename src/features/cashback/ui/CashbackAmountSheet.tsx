import { type RefObject, useRef, useState } from "react";
import type { CashbackQuote } from "../../../shared/contracts/cashback";
import { currencyUnit, formatMinor, minorInput, parseMinorInput } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Input } from "../../../ui/Input";
import { Sheet } from "../../../ui/Sheet";

export function CashbackAmountSheet({
  quote,
  currency,
  open,
  onClose,
  onSave,
  pending = false,
  error,
  returnFocus,
  onCheck,
}: {
  quote: CashbackQuote;
  currency: string;
  open: boolean;
  onClose: () => void;
  onSave: (amountMinor: number) => void;
  pending?: boolean;
  error?: string;
  returnFocus?: RefObject<HTMLElement | null>;
  onCheck?: () => void;
}) {
  const [amount, setAmount] = useState(() => minorInput(quote.spendMinor || quote.maximumMinor, currency));
  const [invalid, setInvalid] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const parsed = parseMinorInput(amount, currency);
  const valid = parsed !== undefined && parsed > 0 && parsed <= quote.maximumMinor;
  return (
    <Sheet
      open={open}
      form
      title="Изменить сумму"
      returnFocus={returnFocus}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
    >
      <form
        ref={form}
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) {
            setInvalid(true);
            form.current?.querySelector<HTMLInputElement>("input")?.focus();
          } else onSave(parsed);
        }}
      >
        <p>
          На балансе {formatMinor(quote.availableMinor, currency)} · можно списать до{" "}
          {formatMinor(quote.maximumMinor, currency)}
        </p>
        <Input
          label="Списать кэшбэк"
          inputMode="decimal"
          unit={currencyUnit(currency)}
          value={amount}
          disabled={pending}
          error={
            invalid && !valid
              ? `Укажите сумму больше 0 и не больше ${formatMinor(quote.maximumMinor, currency)}`
              : undefined
          }
          onChange={(event) => setAmount(event.target.value)}
        />
        <Button variant="ghost" disabled={pending} onClick={() => setAmount(minorInput(quote.maximumMinor, currency))}>
          Максимум
        </Button>
        <p className="text-small text-muted-foreground">При списании кэшбэк не начисляется</p>
        {error && <p role="alert">{error}</p>}
        {onCheck ? (
          <Button full onClick={onCheck} loading={pending}>
            Проверить результат
          </Button>
        ) : (
          <Button full type="submit" loading={pending}>
            Применить
          </Button>
        )}
      </form>
    </Sheet>
  );
}
