import type { PromoOffer } from "../../../../shared/contracts/promo";
import { classify, enabledOffer, type Key } from "./mechanics";
export type Selection = { tab?: string; goal: number | null; list: Key | "drafts" | "history" | null; filter: string };
let lastScope = "";
const selections = new Map<string, Selection>();
export function readSelection(scope: string): Selection {
  if (lastScope !== scope) selections.clear();
  lastScope = scope;
  return selections.get(scope) ?? { goal: null, list: null, filter: "active" };
}
export function saveSelection(scope: string, selection: Selection) {
  selections.set(scope, selection);
}

export function filterRows(offers: PromoOffer[], selection: Selection) {
  return offers
    .filter((o) =>
      selection.list === "drafts"
        ? o.status === "draft"
        : selection.list === "history"
          ? o.personalListing
            ? o.personalListing.status !== "active"
            : ["disabled", "ended"].includes(o.status)
          : !o.personalListing && classify(o.terms) === selection.list,
    )
    .filter((o) =>
      selection.filter === "active"
        ? enabledOffer(o)
        : selection.filter === "history"
          ? ["ended", "disabled"].includes(o.status)
          : selection.filter === "all" || o.status === selection.filter,
    );
}
