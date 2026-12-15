import type { PromoOffer } from "../../../../shared/contracts/promo";
import { formatMinor } from "../../../../shared/money";
import { promoBenefit, promoPeriod } from "./PromoPresentation";
export function offerSubtitle(o: PromoOffer, currency: string, compact = false) {
  const t = o.terms,
    benefit = t.delivery ? `От ${formatMinor(t.minimumMinor ?? 0, currency)}` : promoBenefit(t, currency);
  if (compact) {
    const date =
      t.fromDate && o.status === "scheduled"
        ? `с ${new Date(`${t.fromDate}T12:00:00Z`).toLocaleDateString("ru-RU", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "")}`
        : t.throughDate
          ? `до ${new Date(`${t.throughDate}T12:00:00Z`).toLocaleDateString("ru-RU", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "")}`
          : "";
    return [benefit, t.minimumMinor && !t.delivery ? `от ${formatMinor(t.minimumMinor, currency)}` : "", date]
      .filter(Boolean)
      .join(" · ");
  }
  return `${benefit} · ${o.status === "scheduled" ? "Запланирована · " : ""}${promoPeriod(t.fromDate, t.throughDate)}`;
}
