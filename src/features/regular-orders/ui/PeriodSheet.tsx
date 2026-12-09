import { useState } from "react";
import type { RegularState } from "../../../shared/contracts/regular-orders";
import { Button } from "../../../ui/Button";
import { Radio } from "../../../ui/Radio";
import { Sheet } from "../../../ui/Sheet";
import { useRegularCommand } from "../api";

export function PeriodSheet({
  state,
  mode,
  revision,
  close,
}: {
  state: RegularState;
  mode: "cart" | "profile";
  revision?: number;
  close: () => void;
}) {
  const [period, setPeriod] = useState<7 | 14 | 30>(state.selection?.period ?? state.period),
    command = useRegularCommand();
  const [attempt, setAttempt] = useState<{ value: number | null; key: string }>();
  async function save(value: 7 | 14 | 30 | null) {
    if (command.isPending) return;
    const key = attempt?.value === value ? attempt.key : crypto.randomUUID();
    setAttempt({ value, key });
    try {
      if (mode === "cart")
        await command.mutateAsync({
          action: "cart",
          key,
          input: {
            period: value,
            expectedVersion: state.version,
            programVersion: state.program.version,
            expectedRevision: revision ?? state.cartRevision,
          },
        });
      else if (value !== null)
        await command.mutateAsync({ action: "period", key, input: { period: value, expectedVersion: state.version } });
      // Cart invalidation can briefly unmount this sheet. The promise still closes
      // its parent; an observer-local mutate callback would be dropped on unmount.
      close();
    } catch {
      /* Preserve the existing error and the original key for retry. */
    }
  }

  return (
    <Sheet
      open
      title="Как часто?"
      onOpenChange={(open) => {
        if (!open && !command.isPending) close();
      }}
    >
      <div className="ro-period-sheet min-w-0 ro-grid grid gap-3">
        <fieldset className="ro-period-options grid min-w-0 gap-1 [&_label]:min-h-12">
          <legend className="sr-only">Период регулярного заказа</legend>
          {([7, 14, 30] as const).map((n) => (
            <Radio
              key={n}
              name="regular-period"
              label={`${n} дней`}
              value={n}
              checked={period === n}
              disabled={command.isPending}
              onChange={() => setPeriod(n)}
            />
          ))}
        </fieldset>
        <p className="ro-copy text-meta leading-5 text-muted-foreground">
          Через {period} дней пришлём в Telegram напоминание повторить этот заказ
        </p>
        {command.error && <p role="alert">{command.error.message}</p>}
        <Button full loading={command.isPending} onClick={() => save(period)}>
          {command.error ? "Повторить" : "Готово"}
        </Button>
        {mode === "cart" && state.selection && (
          <Button full variant="ghost" disabled={command.isPending} onClick={() => save(null)}>
            Не делать заказ регулярным
          </Button>
        )}
      </div>
    </Sheet>
  );
}
