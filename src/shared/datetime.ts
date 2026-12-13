import type { TimeChoice } from "./contracts/receiving-time";

export const defaultShopTimeZone = "Asia/Ho_Chi_Minh";

const calendar = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", day: "numeric", month: "long" });
const weekday = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", weekday: "short" });
const clocks = new Map<string, Intl.DateTimeFormat>();

export function shopDateTime(instant: number, timeZone: string) {
  let clock = clocks.get(timeZone);
  if (!clock) {
    clock = new Intl.DateTimeFormat("sv-SE", {
      timeZone,
      dateStyle: "short",
      timeStyle: "short",
      hourCycle: "h23",
    });
    clocks.set(timeZone, clock);
  }
  const [date, time] = clock.format(instant).split(" ");
  return { date, time };
}

export function calendarDate(date: string, offset: number) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
}

export function shopDayStart(date: string, timeZone: string) {
  const minute = 60_000;
  const utc = Date.parse(`${date}T00:00:00Z`) / minute;
  let before = utc - 36 * 60;
  let after = utc + 36 * 60;
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2);
    if (shopDateTime(middle * minute, timeZone).date < date) before = middle;
    else after = middle;
  }
  return after * minute;
}

export function formatShopDay(date: string, timeZone: string, now = Date.now(), compact = false) {
  const { date: today } = shopDateTime(now, timeZone);
  const relative = date === today ? "Сегодня" : date === calendarDate(today, 1) ? "Завтра" : undefined;
  if (compact && relative) return relative;
  const instant = Date.parse(`${date}T00:00:00Z`);
  const day = relative ?? weekday.format(instant);
  return `${day[0].toLocaleUpperCase("ru-RU")}${day.slice(1)}, ${calendar.format(instant)}`;
}

function shortDate(date: string) {
  return date.split("-").reverse().join(".");
}

export function formatShopDate(instant: number, timeZone: string, style?: "long") {
  const date = shopDateTime(instant, timeZone).date;
  if (style === "long")
    return (
      calendar.format(Date.parse(`${date}T00:00:00Z`)) +
      (date.slice(0, 4) === shopDateTime(Date.now(), timeZone).date.slice(0, 4) ? "" : ` ${date.slice(0, 4)}`)
    );
  return shortDate(date);
}

export function formatShopTimestamp(instant: number, timeZone: string) {
  const { date, time } = shopDateTime(instant, timeZone);
  return `${shortDate(date)}, ${time}`;
}

export function formatInterval(slotId: string) {
  return slotId.replace("-", "–");
}

export function formatReceivingTime(time: TimeChoice, timeZone: string) {
  const day = formatShopDay(time.date, timeZone);
  return time.slotId ? `${day} · ${formatInterval(time.slotId)}` : day;
}

export const receivingTimeAfterOrder = "Время согласуем после заказа";

export function formatBuyerReceivingTime(time: TimeChoice, timeZone?: string) {
  if (timeZone) {
    const day = formatShopDay(time.date, timeZone, Date.now(), true);
    return time.slotId ? `${day}, ${formatInterval(time.slotId)}` : day;
  }
  const day = calendar.format(Date.parse(`${time.date}T00:00:00Z`));
  return time.slotId ? `${day} · ${formatInterval(time.slotId)}` : day;
}

const shortCalendar = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", day: "numeric", month: "short" });

export function formatChatDate(instant: number, timeZone: string, today: string) {
  const { date, time } = shopDateTime(instant, timeZone);
  if (date === today) return time;
  const label = shortCalendar.format(Date.parse(`${date}T00:00:00Z`));
  return `${label}${date.slice(0, 4) === today.slice(0, 4) ? "" : ` ${date.slice(0, 4)}`} · ${time}`;
}

type PeriodBoundary = { date: string; time?: string };

function periodBoundary(instant: number, timeZone: string, exclusiveEnd = false): PeriodBoundary {
  const local = shopDateTime(instant, timeZone);
  if (local.time !== "00:00") return local;
  return { date: exclusiveEnd ? calendarDate(local.date, -1) : local.date };
}

export function formatOfferPeriod(
  start: string | number | undefined | null,
  end: string | number | undefined | null,
  timeZone: string,
  now = Date.now(),
) {
  const year = shopDateTime(now, timeZone).date.slice(0, 4);
  const first = typeof start === "number" ? periodBoundary(start, timeZone) : start ? { date: start } : undefined;
  const last = typeof end === "number" ? periodBoundary(end, timeZone, true) : end ? { date: end } : undefined;
  const showYear = [first, last].some((part) => part && part.date.slice(0, 4) !== year);
  const format = ({ date, time }: PeriodBoundary) =>
    `${calendar.format(Date.parse(`${date}T00:00:00Z`))}${showYear ? ` ${date.slice(0, 4)}` : ""}${time ? ` · ${time}` : ""}`;
  if (!last) return first ? `С ${format(first)} · Без срока` : "Без срока";
  if (!first) return `До ${format(last)}${last.time ? "" : " включительно"}`;
  const shorten = !first.time && !last.time && first.date.slice(0, 7) === last.date.slice(0, 7);
  return `С ${shorten ? Number(first.date.slice(-2)) : format(first)} по ${format(last)}`;
}
