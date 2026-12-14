import { CalendarDays } from "lucide-react";
import { calendarDate } from "../../../../shared/datetime";
import { useSellerCalendar } from "../../orders-api";
import { orderCount } from "./workday-ui";

export function PackingDays({
  store,
  day,
  today,
  select,
  calendar,
}: {
  store: string;
  day: string;
  today: string;
  select: (day: string) => void;
  calendar: () => void;
}) {
  const days = Array.from({ length: 4 }, (_, index) => calendarDate(today, index));
  if (!days.includes(day)) days[3] = day;
  return (
    <fieldset className="r6-days" aria-label="День сборки">
      {days.map((date) => (
        <PackingDay
          key={date}
          store={store}
          date={date}
          today={today}
          selected={date === day}
          select={() => select(date)}
        />
      ))}
      <button type="button" aria-label="Календарь" onClick={calendar}>
        <CalendarDays size={22} />
      </button>
    </fieldset>
  );
}
function PackingDay({
  store,
  date,
  today,
  selected,
  select,
}: {
  store: string;
  date: string;
  today: string;
  selected: boolean;
  select: () => void;
}) {
  const query = useSellerCalendar(store, date.slice(0, 7));
  const count = query.data?.counts[date];
  const label =
    date === today
      ? "Сегодня"
      : date === calendarDate(today, 1)
        ? "Завтра"
        : new Intl.DateTimeFormat("ru", { weekday: "short", day: "numeric", timeZone: "UTC" }).format(
            new Date(`${date}T12:00:00Z`),
          );
  return (
    <button type="button" aria-pressed={selected} onClick={select}>
      {label[0].toLocaleUpperCase("ru") + label.slice(1)}
      <small>{query.isError || count === undefined ? "—" : count === 0 ? "0" : orderCount(count)}</small>
    </button>
  );
}
