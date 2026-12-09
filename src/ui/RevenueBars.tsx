import { formatMinor } from "../shared/money";
import "./seller-work.css";
export function RevenueBars({ rows, currency }: { rows: { day: string; value: number }[]; currency: string }) {
  const max = Math.max(...rows.map((r) => r.value));
  const weekday = new Intl.DateTimeFormat("ru", { weekday: "short", timeZone: "UTC" });
  return (
    <div
      className="sh-bars"
      role="img"
      aria-label={`Выручка по дням за 7 дней: ${rows.map((r) => `${r.day}: ${r.value === 0 ? "ноль" : formatMinor(r.value, currency)}`).join("; ")}`}
    >
      {rows.map((r, i) => (
        <div className="sh-bar-day" key={r.day}>
          <div className="sh-bar-track">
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
