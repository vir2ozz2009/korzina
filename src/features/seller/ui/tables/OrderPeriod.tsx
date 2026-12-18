import { useState } from "react";
import { tableOrderPeriod } from "../../../../shared/contracts/seller-tables";
import { calendarDate, shopDateTime } from "../../../../shared/datetime";
import { Button } from "../../../../ui/Button";
import { Radio } from "../../../../ui/Radio";
import { Sheet } from "../../../../ui/Sheet";

export function OrderPeriod({
  open,
  setOpen,
  timeZone,
  download,
  busy,
  message,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  timeZone: string;
  download: (period: { from: string; to: string }) => void;
  busy: boolean;
  message: string;
}) {
  const [kind, setKind] = useState("month");
  const today = shopDateTime(Date.now(), timeZone).date;
  const [dates, setDates] = useState({ from: calendarDate(today, -29), to: today });
  const [touched, setTouched] = useState(false);
  const period =
    kind === "custom"
      ? dates
      : { from: calendarDate(today, kind === "month" ? -29 : kind === "week" ? -6 : 0), to: today };
  const valid = tableOrderPeriod.safeParse(period).success;
  return (
    <Sheet open={open} title="Скачать заказы" onOpenChange={setOpen}>
      <p className="text-small text-muted-foreground">По дате заказа</p>
      <fieldset>
        <legend className="sr-only">Период заказов</legend>
        {[
          ["today", "Сегодня"],
          ["week", "Неделя"],
          ["month", "Месяц"],
          ["custom", "Свои даты"],
        ].map(([value, label]) => (
          <Radio
            key={value}
            name="table-period"
            value={value}
            label={label}
            checked={kind === value}
            disabled={busy}
            onChange={() => setKind(value)}
          />
        ))}
      </fieldset>
      {kind === "custom" && (
        <div className="space-y-3">
          {[
            ["from", "С"],
            ["to", "По"],
          ].map(([key, label]) => (
            <label key={key} className="flex min-h-11 items-center justify-between gap-2 text-label">
              {label}
              <input
                aria-label={label}
                type="date"
                className="min-w-0 rounded-control border border-border p-2"
                value={dates[key as keyof typeof dates]}
                disabled={busy}
                aria-invalid={(touched && !valid) || undefined}
                onChange={(e) => {
                  setTouched(true);
                  setDates({ ...dates, [key]: e.target.value });
                }}
              />
            </label>
          ))}
          {touched && !valid && (
            <p role="alert" className="text-small">
              Укажите даты: начало не позже конца
            </p>
          )}
        </div>
      )}
      <p role="status" className="text-small">
        {busy ? "Готовим файл…" : message}
      </p>
      <Button full disabled={!valid || busy} loading={busy} onClick={() => download(period)}>
        Скачать
      </Button>
    </Sheet>
  );
}
