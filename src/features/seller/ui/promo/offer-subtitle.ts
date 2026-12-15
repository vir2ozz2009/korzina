import { createElement, Fragment } from "react";
import type { PromoOffer } from "../../../../shared/contracts/promo";
import { formatMinor } from "../../../../shared/money";
import { classify } from "./mechanics";
import { offerSentenceText } from "./OfferSentence";
import { promoBenefit } from "./PromoPresentation";
export function offerSubtitle(o: PromoOffer, currency: string, compact = false) {
  const t = o.terms,
    benefit = t.delivery
      ? `От ${formatMinor(t.minimumMinor ?? 0, currency)}`
      : `${t.group ? "" : "−"}${promoBenefit(t, currency)}`;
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
  const date = (value: string) =>
    new Date(`${value}T12:00:00Z`)
      .toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
        ...(Number(value.slice(0, 4)) !== new Date().getFullYear() ? { year: "numeric" } : {}),
      })
      .replace(/\./g, "");
  const period = [
    o.status === "scheduled" && t.fromDate ? `С ${date(t.fromDate)}` : "",
    t.throughDate ? `до ${date(t.throughDate)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  if (classify(t) === "amount")
    return createElement(
      Fragment,
      null,
      createElement("span", null, offerSentenceText(t, currency)),
      createElement("span", null, period || "Без срока"),
    );
  return `${benefit} · ${period || "без срока"}`;
}
