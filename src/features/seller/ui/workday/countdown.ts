// Local display only. No network requests or order status changes.
export function shopInstant(day: string, time: string, zone: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  const nominal = Date.parse(`${day}T${time}:00Z`);
  let epoch = nominal;
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    for (let i = 0; i < 2; i++) {
      const p = Object.fromEntries(formatter.formatToParts(epoch).map((x) => [x.type, x.value]));
      const shown = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
      epoch += nominal - shown;
    }
    return epoch;
  } catch {
    return NaN;
  }
}
export function countdown(day: string, window: string, zone: string, now: number) {
  const parts = window.split(/[–—-]/).map((x) => x.trim());
  if (parts.length > 2) return "";
  const start = shopInstant(day, parts[0], zone),
    end = parts[1] ? shopInstant(day, parts[1], zone) : undefined;
  if (!Number.isFinite(start) || (end !== undefined && (!Number.isFinite(end) || end <= start))) return "";
  if (now >= start) return end === undefined ? "Время наступило" : now < end ? "Окно началось" : "Окно закончилось";
  const minutes = Math.ceil((start - now) / 60000),
    hours = Math.floor(minutes / 60),
    rest = minutes % 60;
  return `через ${hours ? `${hours} ч${rest ? " " : ""}` : ""}${rest ? `${rest} мин` : ""}`;
}
