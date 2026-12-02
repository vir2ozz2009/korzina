import type { z } from "zod";
import {
  type FavoriteProductDraft,
  type FavoriteProductTerms,
  type FavoriteProgram,
  favoriteProductDefaults,
  type favoriteProgramCommand,
  type SellerFavoriteProgram,
} from "../../../src/shared/contracts/favorite-product";
import { ApiError } from "../../../src/shared/errors";
import { participationWindow, selectionCalendar } from "./calendar";
import { sellerFavoriteContext } from "./context";

export const favoriteProgramSetting = "favorite_product_program";
export const publishedProduct = "p.published=1 AND p.visible=1 AND p.has_catalog_offer=1";
const retainedProgramEvents = 100;
const draftProgram: FavoriteProgram = {
  status: "draft",
  revision: 0,
  publishedRevision: null,
  draft: null,
  published: null,
};

type StoredProgram = FavoriteProgram & { activatedAtReset?: number };

export function readFavoriteProgram(
  storage: DurableObjectStorage,
  encoded?: string | null,
  resetRevision = 0,
): FavoriteProgram {
  const value =
    encoded === undefined
      ? storage.sql
          .exec<{ value: string }>("SELECT value FROM settings WHERE key=?", favoriteProgramSetting)
          .toArray()[0]?.value
      : encoded;
  if (!value) return draftProgram;
  const { activatedAtReset = 0, ...program } = JSON.parse(value) as StoredProgram;
  return program.status === "active" && activatedAtReset !== resetRevision
    ? { ...program, status: "disabled" }
    : program;
}

export function assortmentContains(terms: FavoriteProductTerms, productId: string) {
  return terms.assortment.mode === "all" || terms.assortment.productIds.includes(productId);
}

function validateDraft(storage: DurableObjectStorage, terms: FavoriteProductDraft, timeZone: string, now: number) {
  selectionCalendar(now, timeZone, { ...favoriteProductDefaults, ...terms });
  if (terms.threshold?.windowDays) participationWindow(now, timeZone, terms.threshold.windowDays);
  if (terms.assortment?.mode !== "selected" || !terms.assortment.productIds.length) return;
  const ids = [...new Set(terms.assortment.productIds)];
  const { found } = storage.sql
    .exec<{ found: number }>(
      "SELECT COUNT(*) AS found FROM products WHERE id IN (SELECT value FROM json_each(?))",
      JSON.stringify(ids),
    )
    .one();
  if (found !== ids.length || ids.length !== terms.assortment.productIds.length)
    throw new ApiError("VALIDATION", "Проверьте выбранные товары", { field: "assortment" });
}

export function validateFavoriteTerms(
  storage: DurableObjectStorage,
  terms: FavoriteProductTerms,
  timeZone: string,
  now: number,
) {
  validateDraft(storage, terms, timeZone, now);
  const ids = terms.assortment.mode === "selected" ? JSON.stringify(terms.assortment.productIds) : null;
  const suitable = storage.sql
    .exec(
      `SELECT 1 FROM products p WHERE ${publishedProduct}
       AND (p.available_price IS NOT NULL OR (SELECT hide_out_of_stock FROM catalog_state WHERE id=1)=0)
       ${ids === null ? "" : "AND p.id IN (SELECT value FROM json_each(?))"} LIMIT 1`,
      ...(ids === null ? [] : [ids]),
    )
    .toArray().length;
  if (!suitable) throw new ApiError("VALIDATION", "Выберите хотя бы один подходящий товар", { field: "assortment" });
  return terms;
}

export function sellerFavoriteProgram(storage: DurableObjectStorage, resetRevision?: number): SellerFavoriteProgram {
  const program = readFavoriteProgram(storage, undefined, resetRevision);
  const ids = [
    ...new Set(
      [program.draft?.assortment, program.published?.assortment].flatMap((scope) =>
        scope?.mode === "selected" ? scope.productIds : [],
      ),
    ),
  ];
  return {
    ...program,
    defaults: favoriteProductDefaults,
    ...sellerFavoriteContext(storage, ids),
  };
}

export function writeFavoriteProgram(
  storage: DurableObjectStorage,
  input: z.infer<typeof favoriteProgramCommand>,
  actor: string,
  now = Date.now(),
  resetRevision = 0,
): SellerFavoriteProgram {
  const current = sellerFavoriteProgram(storage, resetRevision);
  const { defaults, currency, timeZone, selectedNames: _selectedNames, ...previous } = current;
  if (previous.revision !== input.expectedRevision)
    throw new ApiError("VERSION_CONFLICT", "Условия изменились. Проверьте сводку", current);
  const next: FavoriteProgram = { ...previous, revision: previous.revision + 1 };
  if (input.action === "save") {
    validateDraft(storage, input.terms, timeZone, now);
    next.draft = input.terms;
  } else if (input.action === "publish") {
    next.published = validateFavoriteTerms(storage, input.terms, timeZone, now);
    next.draft = null;
    next.publishedRevision = next.revision;
    next.status = "active";
  } else {
    if (!previous.published || previous.status !== (input.action === "disable" ? "active" : "disabled"))
      throw new ApiError("VALIDATION", "Проверьте статус программы");
    next.status = input.action === "disable" ? "disabled" : "active";
    next.publishedRevision = next.revision;
  }
  storage.sql.exec(
    "INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    favoriteProgramSetting,
    JSON.stringify({
      ...next,
      activatedAtReset: next.status === "active" ? resetRevision : undefined,
    } satisfies StoredProgram),
  );
  storage.sql.exec(
    "INSERT INTO favorite_product_program_events(revision,actor,action,created_at,state) VALUES(?,?,?,?,?)",
    next.revision,
    actor,
    input.action,
    now,
    JSON.stringify({ before: previous, after: next }),
  );
  // Configuration audit is bounded per shop without scheduling work for idle shops.
  if (next.revision > retainedProgramEvents)
    storage.sql.exec(
      "DELETE FROM favorite_product_program_events WHERE revision=?",
      next.revision - retainedProgramEvents,
    );
  return { ...next, defaults, currency, timeZone };
}
