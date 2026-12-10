import { Clock3 } from "lucide-react";
import { useState } from "react";
import { formatInterval, formatShopDay } from "../../../shared/datetime";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import type { ReceivingState } from "../api";
import { useSaveTime } from "../api";
import type { useReceivingTime } from "../useReceivingTime";

export function InlineReceivingTime({
  data,
  selection,
  disabled,
}: {
  data: ReceivingState;
  selection: ReturnType<typeof useReceivingTime>;
  disabled: boolean;
}) {
  const save = useSaveTime();
  const [chosenDay, setChosenDay] = useState<string>();
  const available = selection.schedule.data;
  const day =
    available?.days.find((day) => day.date === (chosenDay ?? selection.time?.date)) ??
    available?.days.find((day) => day.available);
  function choose(date: string, slotId?: string) {
    if (!disabled && !save.isPending) save.mutate({ expectedRevision: data.revision, time: { date, slotId } });
  }
  return (
    <Card className="c34-time">
      <div className="c34-icon-line">
        <Clock3 size={22} />
        <div>
          <h2 className="text-title-3">Когда удобно?</h2>
        </div>
      </div>
      {selection.schedulingLater ? (
        <p>Время согласуем после заказа</p>
      ) : selection.error ? (
        <>
          <p role="alert">Не удалось загрузить время</p>
          <Button variant="secondary" onClick={() => void selection.retry()}>
            Повторить
          </Button>
        </>
      ) : !available ? (
        <p role="status">Проверяем время…</p>
      ) : !day ? (
        <>
          <p>Нет свободного времени в ближайшие 7 дней</p>
          <Button variant="secondary" onClick={() => void selection.retry()}>
            Обновить
          </Button>
        </>
      ) : (
        <>
          {selection.changed && (
            <p role="status" className="text-small">
              Это время уже недоступно. Выберите другое
            </p>
          )}
          <div className="c34-days">
            {available.days.map((item) => (
              <button
                type="button"
                key={item.date}
                disabled={disabled || save.isPending || !item.available}
                title={item.reason === "closed" ? "Не работаем" : item.reason === "full" ? "Занято" : undefined}
                aria-pressed={day.date === item.date}
                onClick={() => {
                  setChosenDay(item.date);
                  if (available.mode === "day") choose(item.date);
                  else if (selection.time && selection.time.date !== item.date)
                    save.mutate({ expectedRevision: data.revision, time: null });
                }}
              >
                {`${formatShopDay(item.date, available.timeZone, Date.now(), true).split(",")[0]}, ${Number(item.date.slice(-2))}`}
              </button>
            ))}
          </div>
          {available.mode === "slots" && (
            <div className="c34-choices">
              {day.intervals.map((slot) => (
                <button
                  type="button"
                  key={slot.id}
                  disabled={disabled || save.isPending || !slot.available}
                  className={selection.time?.date === day.date && selection.time.slotId === slot.id ? "selected" : ""}
                  aria-pressed={selection.time?.date === day.date && selection.time.slotId === slot.id}
                  onClick={() => choose(day.date, slot.id)}
                >
                  {formatInterval(slot.id)}
                </button>
              ))}
            </div>
          )}
          {save.error && <p role="alert">{save.error.message}</p>}
        </>
      )}
    </Card>
  );
}
