import type { CatalogOffer, CatalogPageInput, CatalogTile } from "../../../src/shared/contracts/catalog";
import { ApiError } from "../../../src/shared/errors";
import { readHomeSections } from "../../shop/home-sections";
import { catalogGroupPromos, groupOfferJson } from "../promo/group-catalog";
import { ratingFrom } from "../reviews/read";
import { catalogImage, documentImage } from "./images";
import { readNavigation } from "./navigation";
import {
  documentCountQuery,
  documentQuery,
  liveQuery,
  matchingDocumentQuery,
  photosSql,
  productQuery,
} from "./queries";
import { readRecommendations } from "./recommendations";

type Row = Record<string, SqlStorageValue>;
type TileRow = Row & {
  id: string;
  name: string;
  categoryId: string;
  brandId: string | null;
  photo: string | null;
  variants: string;
};
type Variant = {
  id: string;
  name: string;
  priceMinor: number;
  oldPriceMinor: number | null;
  stock: number | null;
  photoId: string | null;
};

type LiveRow = Row & { categoryId?: string; reviewsEnabled: number; ratingCount: number; ratingSum: number } & Omit<
    CatalogOffer,
    "available" | "visible"
  > & {
    productId: string;
    priceMinor: number;
    visible: number;
    productAvailable: number;
    paused: number;
  };

function asTiles(rows: TileRow[], shopId: string, origin = ""): CatalogTile[] {
  return rows.map(({ photo, variants, ...row }) => ({
    id: row.id,
    name: row.name,
    categoryId: row.categoryId,
    brandId: row.brandId,
    image: documentImage(photo, shopId, origin),
    variants: JSON.parse(variants),
  }));
}

export function readFavoriteTiles(storage: DurableObjectStorage, shopId: string, ids: string[], promotions = false) {
  const query = matchingDocumentQuery({ limit: ids.length }, ids);
  const rows = ids.length ? storage.sql.exec<TileRow>(query.sql, ...query.params).toArray() : [];
  const items = asTiles(rows, shopId);
  const offers = readLive(
    storage,
    items.flatMap(({ variants }) => variants.map(({ id }) => id)),
    true,
    promotions,
  );
  return { items, offers: offers.items, currency: offers.currency };
}

export function readDocument(
  storage: DurableObjectStorage,
  input: CatalogPageInput,
  shopId: string,
  matchingIds?: string[],
  origin = "",
) {
  const { categories, brands } = readNavigation(storage, shopId, origin);
  if (
    (input.category && !categories.some((category) => category.id === input.category)) ||
    (input.brand && !brands.some((brand) => brand.id === input.brand))
  )
    throw new ApiError("NOT_FOUND", "Раздел недоступен");
  const state = storage.sql
    .exec<{ version: number; hide: number; hasMaterials: number }>(
      `SELECT version, hide_out_of_stock AS hide,
      EXISTS(SELECT 1 FROM materials WHERE published=1) AS hasMaterials FROM catalog_state WHERE id=1`,
    )
    .one();
  if (input.after && input.version !== undefined && input.version !== state.version)
    throw new ApiError("VERSION_CONFLICT", "Каталог обновился. Обновите список.");
  const query = matchingIds ? matchingDocumentQuery(input, matchingIds) : documentQuery(input, Boolean(state.hide));
  const rows = storage.sql.exec<TileRow>(query.sql, ...query.params).toArray();
  const items = asTiles(rows.slice(0, input.limit), shopId, origin);
  const countQuery = input.count ? documentCountQuery(input, Boolean(state.hide)) : undefined;
  return {
    catalogVersion: state.version,
    hasMaterials: Boolean(state.hasMaterials),
    count: countQuery ? storage.sql.exec<{ count: number }>(countQuery.sql, ...countQuery.params).one().count : null,
    categories: input.home && !readHomeSections(storage).categories ? [] : categories,
    brands,
    items,
    next: rows.length > input.limit ? (items.at(-1)?.id ?? null) : null,
  };
}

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
        row.visible && row.productAvailable && !row.paused && (row.stock === null || row.stock > 0),
      );
      return {
        ...(row.productAvailable &&
          (!state.hideOutOfStock || available) && {
            rating: ratingFrom(Boolean(state.reviewsEnabled), row.ratingCount, row.ratingSum),
          }),
        id: row.id,
        productId: row.productId,
        priceMinor: row.priceMinor,
        oldPriceMinor: row.oldPriceMinor,
        stock: row.stock,
        available,
        ...(groupPromos && { groupPromos: groupPromos({ ...row, available }, row.productId ?? "", row.categoryId) }),
        visible: Boolean(row.visible && row.productAvailable && (includeSoldOut || !state.hideOutOfStock || available)),
      };
    }),
  };
}

export function readProduct(
  storage: DurableObjectStorage,
  id: string,
  shopId: string,
  origin: string,
  promotions = false,
) {
  const now = Date.now();
  const row = storage.sql
    .exec<
      Row & {
        id: string;
        name: string;
        description: string;
        ingredients: string;
        storageNotes: string;
        recommendations: "auto" | "manual" | "off";
        recommendationIds: string;
        salePause: number | null;
        categoryId: string;
        brandId: string | null;
        brandName: string | null;
        catalogVersion: number;
        currency: string;
        hideOutOfStock: number;
        variants: string;
        groupOffers?: string;
        bundleParts?: string;
      }
    >(productQuery(promotions, now), id)
    .toArray()[0];
  if (!row) throw new ApiError("NOT_FOUND", "Товар больше недоступен");
  const groupPromos =
    row.groupOffers && row.groupOffers !== "[]"
      ? catalogGroupPromos(storage, row.groupOffers, now, row.currency, JSON.parse(row.bundleParts ?? "[]"))
      : undefined;
  const variants = (JSON.parse(row.variants) as (Variant & { paused: number })[]).map(({ paused, ...v }) => {
    const available = row.salePause === null && !paused && (v.stock === null || v.stock > 0);
    return {
      ...v,
      available,
      ...(groupPromos && { groupPromos: groupPromos({ ...v, available }, row.id, row.categoryId) }),
    };
  });
  if (!variants.length || (row.hideOutOfStock && variants.every((v) => !v.available)))
    throw new ApiError("NOT_FOUND", "Товар больше недоступен");
  const photos = storage.sql
    .exec<{
      id: string;
      edgeColor: string | null;
      contentBox: string | null;
      cropPosition: string | null;
      width: number | null;
      height: number | null;
    }>(photosSql, id)
    .toArray();
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    ingredients: row.ingredients,
    storageNotes: row.storageNotes,
    categoryId: row.categoryId,
    brandId: row.brandName ? row.brandId : null,
    brandName: row.brandName,
    recommendations: readRecommendations(storage, shopId, row, promotions),
    catalogVersion: row.catalogVersion,
    currency: row.currency,
    variants: row.hideOutOfStock ? variants.filter((v) => v.available) : variants,
    images: photos.map((p) => ({
      id: p.id,
      ...catalogImage(p.id, shopId, origin, {
        edgeColor: p.edgeColor ?? undefined,
        contentBox: p.contentBox ? JSON.parse(p.contentBox) : undefined,
        cropPosition: p.cropPosition ? JSON.parse(p.cropPosition) : undefined,
        width: p.width ?? undefined,
        height: p.height ?? undefined,
      }),
    })),
  };
}
