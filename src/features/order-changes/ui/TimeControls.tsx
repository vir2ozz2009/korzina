import { Clock3 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { useToast } from "../../../app/shell/ToastProvider";
import type { TimeChange, TimeChangeInput } from "../../../shared/contracts/order-changes";
import type { TimeChoice } from "../../../shared/contracts/receiving-time";
import {
  formatBuyerReceivingTime,
  formatReceivingTime,
  formatShopDay,
  receivingTimeAfterOrder,
} from "../../../shared/datetime";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Radio } from "../../../ui/Radio";
import { Sheet } from "../../../ui/Sheet";
import { useChangeTime, useOrderAvailability } from "../api";

export function TimeControls({
  number,
  revision,
  store,
  time,
  timeZone,
  change,
  editable,
  compositionPending,
  initialOpen = false,
  compact = false,
  receiving,
}: {
  number: number;
  revision: number;
  store?: string;
  time: TimeChoice | null;
  timeZone: string;
  change?: TimeChange;
  editable: boolean;
  compositionPending?: boolean;
  initialOpen?: boolean;
  compact?: boolean;
  receiving?: ReactNode;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [choice, setChoice] = useState<TimeChoice>();
  const availability = useOrderAvailability(number, open, store);
  const command = useChangeTime(number, store);
  const toast = useToast();
  const side = store ? "seller" : "buyer";
  const active = change?.status === "pending";
  const offered = active && change.by !== side;
  const own = active && change.by === side;
  const format = (value: TimeChoice | null) =>
    value
      ? store
        ? formatReceivingTime(value, timeZone)
        : formatBuyerReceivingTime(value, compact ? timeZone : undefined)
      : store
        ? "Время согласуем"
        : receivingTimeAfterOrder;
  const buyerOffer = !store && offered;
  const show = () => {
    command.reset();
    setChoice(undefined);
    setOpen(true);
  };
  const submit = (input: TimeChangeInput) =>
    command.mutate(input, {
      onSuccess: () => {
        setOpen(false);
        toast(input.action === "accept" || (!time && store) ? "Время изменено" : "Готово");
      },
      onError: () => {
        if (open) void availability.refetch();
      },
    });
  if (!editable && !change && !receiving) return null;
  return (
    <>
      {active && (
        <Card
          className={compact ? "replacement-banner" : buyerOffer ? "r1-time-offer bg-background!" : undefined}
          id={compact ? "r5-time-proposal" : undefined}
          tabIndex={compact ? -1 : undefined}
        >
          {compact ? (
            <>
              <h2>{own ? "Вы предложили другое время" : "Магазин предлагает другое время"}</h2>
              <p>
                {format(time)} → {format(change.proposed)}
              </p>
              <p>Пока предложение не принято, время остаётся прежним.</p>
            </>
          ) : buyerOffer ? (
            <>
              <h2 className="flex items-start gap-2.5 text-label">
                <Clock3 size={22} className="shrink-0 text-primary-text" aria-hidden />
                Магазин предлагает другое время
              </h2>
              <p className="text-title-3">{format(change.proposed)}</p>
            </>
          ) : (
            <>
              <h2 className="text-title-3">
                {change.by === "seller" ? "Магазин предлагает другое время" : "Покупатель просит изменить время"}
              </h2>
              <p>Сейчас · {format(time)}</p>
              <p className="text-label">Предложено · {format(change.proposed)}</p>
            </>
          )}
          {offered && editable && (
            <div className="grid gap-2">
              <Button
                full
                variant={buyerOffer ? "soft" : "primary"}
                loading={command.isPending}
                onClick={() => submit({ action: "accept", expectedVersion: revision, changeId: change.id })}
              >
                {compact ? "Принять" : buyerOffer ? "Принять время" : "Подходит"}
              </Button>
              <Button full variant="secondary" disabled={command.isPending} onClick={show}>
                {compact ? "Другое время" : store ? "Предложить другое" : "Выбрать другое время"}
              </Button>
              {store && (
                <Button
                  full
                  variant="ghost"
                  disabled={command.isPending}
                  onClick={() => submit({ action: "keep", expectedVersion: revision, changeId: change.id })}
                >
                  Оставить прежнее время
                </Button>
              )}
            </div>
          )}
          {own && editable && (
            <Button
              full
              variant="secondary"
              disabled={command.isPending}
              onClick={() => submit({ action: "withdraw", expectedVersion: revision, changeId: change.id })}
            >
              Отозвать предложение
            </Button>
          )}
        </Card>
      )}
      {!compact && change && !active && (store || change.status !== "withdrawn") && (
        <p className="text-small" role="status">
          {change.status === "accepted"
            ? `Время изменено · ${format(time)}`
            : change.status === "withdrawn"
              ? "Предложение отозвано"
              : "Время осталось прежним"}
        </p>
      )}
      {!compact && editable && !active && !compositionPending && (
        <Button full variant="secondary" className={store ? undefined : "bg-card!"} onClick={show}>
          {store ? "Изменить время" : "Попросить другое время"}
        </Button>
      )}
      {compact && receiving && (
        <Card className="r5-card receiving">
          {receiving}
          <div className="receiving-row">
            <Clock3 size={22} />
            <span className="grow">{format(time)}</span>
            {editable && !active && (
              <button type="button" className="text-button" onClick={show}>
                Другое время
              </button>
            )}
          </div>
        </Card>
      )}
      {!open && command.error && <p role="alert">{command.error.message}</p>}
      {open && (
        <Sheet
          open
          title={store ? "Новое время" : "Выбрать другое время"}
          onOpenChange={(visible) => {
            if (!visible && !command.isPending) setOpen(false);
          }}
        >
          <QueryBoundary query={availability} template="form">
            {(data) => {
              const options = data.days
                .flatMap<TimeChoice>((day) =>
                  data.mode === "day"
                    ? day.available
                      ? [{ date: day.date }]
                      : []
                    : day.intervals
                        .filter((slot) => slot.available)
                        .map((slot) => ({ date: day.date, slotId: slot.id })),
                )
                .filter((option) => option.date !== time?.date || option.slotId !== time?.slotId);
              const selected = options.find((value) => value.date === choice?.date && value.slotId === choice?.slotId);
              return (
                <>
                  {store && <p className="text-small">Часовой пояс магазина · {data.timeZone}</p>}
                  {!options.length && <p>Свободного времени пока нет</p>}
                  <fieldset className="space-y-1" disabled={command.isPending}>
                    {options.map((option) => (
                      <Radio
                        key={`${option.date}:${option.slotId ?? ""}`}
                        name="order-time"
                        label={
                          data.mode === "day"
                            ? `${formatShopDay(option.date, data.timeZone)} · В течение дня`
                            : store
                              ? formatReceivingTime(option, data.timeZone)
                              : formatBuyerReceivingTime(option)
                        }
                        checked={option.date === choice?.date && option.slotId === choice?.slotId}
                        onChange={() => setChoice(option)}
                      />
                    ))}
                  </fieldset>
                  {command.error && <p role="alert">{command.error.message}</p>}
                  <Button
                    full
                    disabled={!selected}
                    loading={command.isPending}
                    onClick={() => {
                      if (!selected) return;
                      submit(
                        offered && change
                          ? { action: "counter", expectedVersion: revision, changeId: change.id, time: selected }
                          : { action: "propose", expectedVersion: revision, time: selected },
                      );
                    }}
                  >
                    {store ? (time ? "Предложить время" : "Сохранить время") : "Попросить перенос"}
                  </Button>
                </>
              );
            }}
          </QueryBoundary>
        </Sheet>
      )}
    </>
  );
}
