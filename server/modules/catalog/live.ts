import type { CatalogOffer } from "../../../src/shared/contracts/catalog";
import { catalogGroupPromos, groupOfferJson } from "../promo/group-catalog";
import { ratingFrom } from "../reviews/read";
import { liveQuery } from "./queries";

type Row = Record<string, SqlStorageValue>;
type LiveRow = Row & { categoryId?: string; reviewsEnabled: number; ratingCount: number; ratingSum: number } & Omit<
    CatalogOffer,
    "available" | "visible" | "madeToOrder" | "paused"
  > & {
    productId: string;
    priceMinor: number;
    visible: number;
    productAvailable: number;
    paused: number;
    madeToOrder: number;
    guideMinor: number | null;
  };

export function readLive(storage: DurableObjectStorage, ids: string[], includeSoldOut = false, promotions = false) {
  const now = Date.now();
  const state = storage.sql
    .exec<{
      currency: string;
      hideOutOfStock: number;
      catalogVersion: number;
      reviewsEnabled: number;
      groupOffers?: string;
    }>(
      `SELECT reviews_enabled AS reviewsEnabled,currency,hide_out_of_stock AS hideOutOfStock,version AS catalogVersion
      ${promotions ? `, ${groupOfferJson(now)}` : ""} FROM catalog_state WHERE id=1`,
    )
    .one();
  const groupPromos =
    state.groupOffers && state.groupOffers !== "[]"
      ? catalogGroupPromos(storage, state.groupOffers, now, state.currency)
      : undefined;
  const query = liveQuery(ids, promotions, now, state.groupOffers?.includes('"type":"categories"'));
  const rows = ids.length ? storage.sql.exec<LiveRow>(query.sql, ...query.params).toArray() : [];
  const offers = new Map(rows.map((row) => [row.id, row]));
  return {
    catalogVersion: state.catalogVersion,
    currency: state.currency,
    hideOutOfStock: Boolean(state.hideOutOfStock),
    // Tombstones remove deleted SKUs from an older public snapshot without retaining stale prices.
    items: ids.map((id): CatalogOffer => {
      const row = offers.get(id);
      if (!row)
        return {
          id,
          productId: null,
          priceMinor: null,
          oldPriceMinor: null,
          stock: null,
          visible: false,
          available: false,
        };
      const available = Boolean(
        row.visible && row.productAvailable && !row.paused && (row.madeToOrder || row.stock === null || row.stock > 0),
      );
      return {
        ...(row.productAvailable &&
          (!state.hideOutOfStock || available) && {
            rating: ratingFrom(Boolean(state.reviewsEnabled), row.ratingCount, row.ratingSum),
          }),
        ...(row.madeToOrder && { madeToOrder: true, guideMinor: row.guideMinor }),
        id: row.id,
        productId: row.productId,
        priceMinor: row.priceMinor,
        oldPriceMinor: row.madeToOrder ? null : row.oldPriceMinor,
        stock: row.stock,
        available,
        ...(!row.madeToOrder && {
          canRestock:
            row.stock === 0 && !!row.visible && !!row.productAvailable && !row.paused && !state.hideOutOfStock,
        }),
        paused: !!row.paused,
        ...(groupPromos && { groupPromos: groupPromos({ ...row, available }, row.productId ?? "", row.categoryId) }),
        visible: Boolean(row.visible && row.productAvailable && (includeSoldOut || !state.hideOutOfStock || available)),
      };
    }),
  };
}
