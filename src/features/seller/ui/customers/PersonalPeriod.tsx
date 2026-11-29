import { useEffect, useState } from "react";
import { calendarDate, defaultShopTimeZone, shopDateTime, shopDayStart } from "../../../../shared/datetime";
import { Chip } from "../../../../ui/Chip";
import { Input } from "../../../../ui/Input";
export function PersonalPeriod({
  period,
  setPeriod,
  today,
  date,
  setDate,
  throughDate,
  timeZone,
}: {
  period: string;
  setPeriod: (value: string) => void;
  today: string;
  date: string;
  setDate: (value: string) => void;
  throughDate: string | null;
  timeZone?: string;
}) {
  return (
    <div className="space-y-2">
      <h2 className="text-title-3">Срок действия скидки</h2>
      <div className="flex flex-wrap gap-2">
        {[
          ["7", "7 дней"],
          ["30", "30 дней"],
          ["custom", "Своя дата"],
          ["none", "Без срока"],
        ].map(([key, label]) => (
          <Chip
            key={key}
            selected={period === key}
            onClick={() => {
              if (key !== period) {
                setPeriod(key);
                if (key === "custom" && !date) setDate(today);
              }
            }}
          >
            {label}
          </Chip>
        ))}
      </div>
      {period === "custom" && (
        <Input
          label="Дата окончания"
          type="date"
          min={today}
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
      )}
      <p className="text-small text-muted-foreground">
        {throughDate ? `Действует по ${throughDate} включительно` : "Без срока"} · По времени магазина (
        {timeZone ?? defaultShopTimeZone})
      </p>
      {throughDate && throughDate < today && <p role="alert">Выберите сегодняшнюю или будущую дату</p>}
    </div>
  );
}

export function useOfferPeriod(timeZone: string | undefined, permanent: boolean) {
  const zone = timeZone ?? defaultShopTimeZone;
  const [period, setPeriodValue] = useState(permanent ? "none" : "7");
  const [periodStart, setPeriodStart] = useState(() => shopDateTime(Date.now(), zone).date);
  const [date, setDate] = useState("");
  const today = shopDateTime(Date.now(), zone).date;
  const [, setClockTick] = useState(0);
  useEffect(() => {
    const nextDay = shopDayStart(calendarDate(today, 1), zone);
    const timer = setTimeout(() => setClockTick((tick) => tick + 1), Math.max(1, nextDay - Date.now() + 100));
    return () => clearTimeout(timer);
  }, [today, zone]);
  const setPeriod = (next: string) => {
    setPeriodStart(shopDateTime(Date.now(), zone).date);
    setPeriodValue(next);
  };
  const throughDate =
    period === "none" ? null : period === "custom" ? date : calendarDate(periodStart, Number(period) - 1);
  return { period, setPeriod, date, setDate, today, throughDate };
}
