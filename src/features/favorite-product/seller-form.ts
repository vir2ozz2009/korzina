import type {
  FavoriteProductDraft,
  FavoriteProductTerms,
  SellerFavoriteProgram,
} from "../../shared/contracts/favorite-product";
import { fromBasisPoints, minorInput, parseMinorInput, toBasisPoints } from "../../shared/money";
export function fieldsOf(p: SellerFavoriteProgram) {
  const t = p.draft ?? p.published ?? p.defaults;
  const n = (v: number | undefined) => (v === undefined ? "" : String(v));
  return {
    rate: n(t.rateBps === undefined ? undefined : fromBasisPoints(t.rateBps)),
    scope: t.assortment?.mode ?? "all",
    ids: t.assortment?.mode === "selected" ? t.assortment.productIds : [],
    start: t.startMode ?? p.defaults.startMode,
    purchases: !!t.threshold,
    minimum: t.threshold?.amountMinor ? minorInput(t.threshold.amountMinor, p.currency) : "",
    window: n(t.threshold?.windowDays),
    finite: t.durationDays !== null && (t.durationDays !== undefined || p.draft?.durationMode === "finite"),
    days: n(t.durationDays ?? undefined),
    change: n(t.changeDays),
  };
}
export type Fields = ReturnType<typeof fieldsOf>;
export const day = (s: string) => (/^\d+$/u.test(s) && Number(s) > 0 && Number(s) <= 3652058 ? Number(s) : undefined);
export function draftOf(f: Fields, currency: string): FavoriteProductDraft {
  const amount = parseMinorInput(f.minimum, currency);
  const rate = toBasisPoints(f.rate);
  return {
    rateBps: /^\d+(?:[.,]\d{1,2})?$/u.test(f.rate) && rate > 0 && rate <= 10000 ? rate : undefined,
    assortment: f.scope === "all" ? { mode: "all" } : { mode: "selected", productIds: f.ids },
    startMode: f.start,
    threshold: f.purchases ? { amountMinor: amount || undefined, windowDays: day(f.window) } : null,
    durationDays: f.finite ? day(f.days) : null,
    ...(f.finite && !f.days && { durationMode: "finite" as const }),
    changeDays: day(f.change),
  };
}
export function invalidDraft(f: Fields, t: FavoriteProductDraft) {
  return (
    (f.rate && !t.rateBps) ||
    (f.change && !t.changeDays) ||
    (f.finite && f.days && !t.durationDays) ||
    (f.purchases && ((f.minimum && !t.threshold?.amountMinor) || (f.window && !t.threshold?.windowDays)))
  );
}
export function complete(t: FavoriteProductDraft): t is FavoriteProductTerms {
  return (
    !!t.rateBps &&
    !!t.changeDays &&
    t.durationDays !== undefined &&
    (t.threshold === null || !!(t.threshold?.amountMinor && t.threshold.windowDays)) &&
    !!t.assortment &&
    (t.assortment.mode === "all" || !!t.assortment.productIds.length)
  );
}
