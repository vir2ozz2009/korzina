import type { TableChange, TableRow } from "../../../src/shared/contracts/seller-tables";
import { ApiError } from "../../../src/shared/errors";
import { normalize } from "./catalog";
import type { buildPlan } from "./plan";

// Check the selected merge against the already-read packs, before writes; no per-product rereads.
export function validateMerge(
  plan: ReturnType<typeof buildPlan>,
  product: string,
  rows: TableRow[],
  edits: TableChange[],
) {
  const final = new Map(
    (plan.products.get(product) ?? []).map((v) => [
      v.id,
      { unit: v.unit, price: v.price, oldPrice: v.oldPrice, promo: v.promoStarts !== null || v.promoEnds !== null },
    ]),
  );
  for (const row of rows)
    if (!row.values.variant)
      final.set(`new:${row.row}`, {
        unit: String(row.values.unit ?? ""),
        price: Number(row.values.price ?? 0),
        oldPrice: row.values.oldPrice == null ? null : Number(row.values.oldPrice),
        promo: false,
      });
  for (const edit of edits) {
    const variant = final.get(edit.variant);
    if (!variant) continue;
    if (edit.field === "unit") variant.unit = String(edit.value);
    if (edit.field === "price") variant.price = Number(edit.value);
    if (edit.field === "oldPrice") variant.oldPrice = edit.value === null ? null : Number(edit.value);
  }
  const names = [...final.values()].map((v) => normalize(v.unit));
  if (
    [...final.values()].some(
      (v) => (v.oldPrice !== null && v.oldPrice <= v.price) || (v.promo && v.oldPrice === null),
    ) ||
    new Set(names).size !== names.length ||
    (names.length > 1 && names.includes(""))
  )
    throw new ApiError("VALIDATION", "Проверьте цены и названия фасовок с выбранными текущими значениями");
}
