import { Repeat2 } from "lucide-react";
import { useState } from "react";
import { useToast } from "../../../app/shell/ToastProvider";
import { fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Checkbox } from "../../../ui/Checkbox";
import { SkeletonRow } from "../../../ui/SkeletonRow";
import { useRegular, useRegularCommand } from "../api";
import { PeriodSheet } from "./PeriodSheet";

export function RegularCart({ revision, disabled }: { revision: number; disabled: boolean }) {
  const query = useRegular(),
    [open, setOpen] = useState(false),
    command = useRegularCommand(),
    [key] = useState(() => crypto.randomUUID());
  const state = query.data;
  if (query.isError)
    return (
      <Card>
        <p role="alert">Не удалось загрузить регулярные заказы</p>
        <Button full variant="secondary" onClick={() => void query.refetch()}>
          Повторить
        </Button>
      </Card>
    );
  if (!state) return null;
  const unavailable = !state.telegram || !state.program.active;
  if (unavailable) {
    if (!state.selection) return null;
    return (
      <Card>
        <p className="ro-copy text-meta leading-5 text-muted-foreground">Условия регулярного заказа изменились</p>
        <Button
          full
          loading={command.isPending}
          onClick={() =>
            command.mutate({
              action: "cart",
              key,
              input: {
                period: null,
                expectedRevision: revision,
                expectedVersion: state.version,
                programVersion: state.program.version,
              },
            })
          }
        >
          Подтвердить обычный заказ
        </Button>
        {command.error && <p role="alert">{command.error.message}</p>}
      </Card>
    );
  }
  const period = state.selection?.period ?? state.period;
  return (
    <>
      <Card className="ro-cart-regular pt-2.5 pb-2.5 [&_.text-small]:text-caption [&_.text-small]:leading-[1.125rem] [&_.text-small]:font-normal">
        <Checkbox
          label={
            state.enabled || state.selection ? `Регулярный заказ · каждые ${period} дней` : "Сделать заказ регулярным"
          }
          description={
            !state.promotions || !state.program.rateBps
              ? "Напомним повторить заказ"
              : `Скидка ${fromBasisPoints(state.program.rateBps)}% на следующий заказ`
          }
          checked={state.enabled || !!state.selection}
          disabled={disabled}
          onChange={() => setOpen(true)}
        />
      </Card>
      {open && <PeriodSheet state={state} mode="cart" revision={revision} close={() => setOpen(false)} />}
    </>
  );
}
// HOME-QUICK: the home shortcut opens the profile with #regular and focuses this area once.
function focusRegular(node: HTMLDivElement | null) {
  if (!node || window.location.hash !== "#regular") return;
  node.scrollIntoView({ block: "center" });
  node.focus({ preventScroll: true });
}
export function RegularProfile() {
  const query = useRegular(),
    command = useRegularCommand(),
    [open, setOpen] = useState(false),
    [key] = useState(() => crypto.randomUUID()),
    toast = useToast();
  if (query.isLoading)
    return (
      <Card>
        <SkeletonRow />
      </Card>
    );
  if (query.isError)
    return (
      <Card>
        <p role="alert">Не удалось загрузить регулярные заказы</p>
        <Button full variant="secondary" onClick={() => void query.refetch()}>
          Повторить
        </Button>
      </Card>
    );
  const state = query.data;
  if (!state || (!state.enabled && !state.offer)) return null;
  const expiry =
    state.offer &&
    new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", day: "numeric", month: "long" }).format(
      new Date(`${state.offer.throughDate}T00:00:00Z`),
    );
  return (
    <>
      <Card
        id="regular"
        tabIndex={-1}
        ref={focusRegular}
        className="ro-profile-regular outline-none [&_.ro-heading]:items-start [&_.ro-heading>div]:min-w-0"
      >
        {state.enabled && (
          <>
            <div className="ro-heading flex items-center gap-2.5">
              <Repeat2 size={22} />
              <div>
                <p className="text-label">Регулярный заказ · каждые {state.period} дней</p>
              </div>
            </div>
            {!state.program.active && (
              <p className="ro-copy text-meta leading-5 text-muted-foreground">Приостановлено магазином</p>
            )}
          </>
        )}
        {state.offer && (
          <p className="ro-profile-offer text-meta text-primary-strong wrap-anywhere">
            {`Скидка ${fromBasisPoints(state.offer.rateBps)}% на следующий заказ · до ${expiry}`}
          </p>
        )}
        {state.enabled && (
          <div className="ro-inline-actions flex flex-wrap gap-x-6">
            <button
              type="button"
              className="ro-link inline-flex min-h-11 items-center text-left text-meta leading-5 font-semibold text-primary-strong"
              disabled={command.isPending}
              onClick={() => setOpen(true)}
            >
              Изменить
            </button>
            <button
              type="button"
              className="ro-link inline-flex min-h-11 items-center text-left text-meta leading-5 font-semibold text-primary-strong"
              disabled={command.isPending}
              onClick={() =>
                command.mutate(
                  { action: "disable", input: {}, key },
                  { onSuccess: () => toast("Напоминания отключены") },
                )
              }
            >
              Отключить
            </button>
          </div>
        )}
        {command.error && <p role="alert">{command.error.message}</p>}
      </Card>
      {open && <PeriodSheet state={state} mode="profile" close={() => setOpen(false)} />}
    </>
  );
}
