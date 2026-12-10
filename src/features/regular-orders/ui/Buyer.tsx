import { useLocation } from "@tanstack/react-router";
import { Repeat2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useToast } from "../../../app/shell/ToastProvider";
import { fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Checkbox } from "../../../ui/Checkbox";
import { SkeletonRow } from "../../../ui/SkeletonRow";
import { useRegular, useRegularCommand } from "../api";
import { PeriodSheet } from "./PeriodSheet";

export function RegularCart({ revision, disabled }: { revision: number; disabled: boolean }) {
  const query = useRegular(true, revision),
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
      <Card className="c34-regular ro-cart-regular">
        <div className="flex items-center gap-2.5">
          <Repeat2 size={22} className="shrink-0 text-primary-text" />
          <div className="min-w-0 flex-1">
            <Checkbox
              trailingRound
              label={
                state.selection
                  ? `Повторять каждые ${period} дней`
                  : state.enabled
                    ? `Напоминания каждые ${period} дней`
                    : "Сделать заказ регулярным"
              }
              description={
                !state.promotions || !state.program.rateBps
                  ? undefined
                  : `Скидка ${fromBasisPoints(state.program.rateBps)}% на следующий заказ`
              }
              checked={!!state.selection}
              disabled={disabled}
              onChange={() => setOpen(true)}
            />
          </div>
        </div>
      </Card>
      {open && <PeriodSheet state={state} mode="cart" revision={revision} close={() => setOpen(false)} />}
    </>
  );
}
export function RegularProfile() {
  const hash = useLocation({ select: (location) => location.hash });
  const area = useRef<HTMLElement>(null);
  const focused = useRef(false);
  const query = useRegular(),
    command = useRegularCommand(),
    [open, setOpen] = useState(false),
    [key] = useState(() => crypto.randomUUID()),
    toast = useToast();
  useEffect(() => {
    if (!query.data || hash !== "regular-order" || !area.current || focused.current) return;
    focused.current = true;
    area.current.scrollIntoView({ block: "center" });
    area.current.focus({ preventScroll: true });
  }, [hash, query.data]);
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
      <section id="regular-order" ref={area} tabIndex={-1} aria-label="Регулярный заказ" className="q145-regular">
        <Card className="ro-profile-regular [&_.ro-heading]:items-start [&_.ro-heading>div]:min-w-0">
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
      </section>
      {open && <PeriodSheet state={state} mode="profile" close={() => setOpen(false)} />}
    </>
  );
}
