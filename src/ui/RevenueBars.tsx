import { formatMinor } from "../shared/money";
export function RevenueBars({ rows, currency }: { rows: { day: string; value: number }[]; currency: string }) {
  const max = Math.max(...rows.map((r) => r.value));
  const weekday = new Intl.DateTimeFormat("ru", { weekday: "short", timeZone: "UTC" });
  return (
    <div
      className="sh-bars ml-auto flex h-17 min-w-25 max-w-47.5 flex-1 max-[23.4375rem]:flex-[0_1_8.75rem] items-end gap-1.25"
      role="img"
      aria-label={`Выручка по дням за 7 дней: ${rows.map((r) => `${r.day}: ${r.value === 0 ? "ноль" : formatMinor(r.value, currency)}`).join("; ")}`}
    >
      {rows.map((r, i) => (
        <div className="sh-bar-day min-w-0 flex-1 text-center [&>span]:block [&>span]:pt-0.75" key={r.day}>
          <div className="sh-bar-track flex h-12.5 items-end border-b border-border [&>span]:block [&>span]:w-full [&>span]:rounded-pill [&>span]:bg-primary [&>span:not(.is-last)]:opacity-45">
            <span
              style={{ height: r.value === 0 ? 0 : Math.max(6, (r.value / max) * 50) }}
              className={i === rows.length - 1 ? "is-last" : ""}
            />
          </div>
          <span className="text-micro text-muted-foreground">{weekday.format(new Date(`${r.day}T12:00:00Z`))}</span>
        </div>
      ))}
    </div>
  );
}
