import type { FavoriteProductTerms } from "../../../src/shared/contracts/favorite-product";
import { calendarDate, shopDateTime, shopDayStart } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";

type CalendarTerms = Pick<FavoriteProductTerms, "startMode" | "durationDays" | "changeDays">;
type CalendarField = "durationDays" | "changeDays" | "windowDays";

function shift(date: string, offset: number, field: CalendarField) {
  try {
    const result = calendarDate(date, offset);
    if (/^(?!0000)\d{4}-\d{2}-\d{2}$/u.test(result)) return result;
  } catch {}
  throw new ApiError("VALIDATION", "Число дней выходит за допустимый диапазон", { field });
}

export function selectionCalendar(now: number, timeZone: string, terms: CalendarTerms) {
  const { date } = shopDateTime(now, timeZone);
  const startAt = terms.startMode === "immediate" ? now : shopDayStart(shift(date, 1, "durationDays"), timeZone);
  const startDate = shopDateTime(startAt, timeZone).date;
  return {
    startAt,
    endAt:
      terms.durationDays === null ? null : shopDayStart(shift(startDate, terms.durationDays, "durationDays"), timeZone),
    nextChangeAt: shopDayStart(shift(date, terms.changeDays, "changeDays"), timeZone),
    startDate,
  };
}

export function participationWindow(now: number, timeZone: string, days: number) {
  const toDate = shopDateTime(now, timeZone).date;
  const fromDate = shift(toDate, 1 - days, "windowDays");
  return { checkedAt: now, fromAt: shopDayStart(fromDate, timeZone), fromDate, toDate };
}
