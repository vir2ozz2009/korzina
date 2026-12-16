import type { Material, MaterialDraft, MaterialKind } from "../../../src/shared/contracts/materials";
import { ApiError } from "../../../src/shared/errors";
import type { ShopEnv } from "../../shop/env";
import { documentImage } from "../catalog/images";
import { readDocument, readLive, readProduct } from "../catalog/service";
import { materialPhotoJsonSql } from "./photos";
import { buyable, readHomeMaterials, readMaterial } from "./read";

export function previewMaterial(
  env: ShopEnv["Bindings"],
  kind: MaterialKind,
  draft: MaterialDraft,
  actor: string,
  editId?: string,
) {
  const { storage, shop } = env;
  const before = editId ? readMaterial(storage, shop.id, kind, editId) : undefined;
  let ids = kind === "collections" ? draft.products : [];
  const products = storage.sql
    .exec<{ id: string }>(
      `SELECT p.id FROM products p WHERE p.id IN (SELECT value FROM json_each(?)) AND ${buyable}`,
      JSON.stringify(ids),
    )
    .toArray()
    .map((row) => row.id);
  let target: ReturnType<typeof readProduct> | Material | undefined;
  try {
    if (draft.action === "product" && draft.targetId)
      target = readProduct(storage, draft.targetId, shop.id, env.media.MEDIA_PUBLIC_URL, env.features.promotions);
    if (draft.action === "collection" && draft.targetId) {
      target = readMaterial(storage, shop.id, "collections", draft.targetId, false, env.media.MEDIA_PUBLIC_URL);
      ids = target.products;
    }
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "NOT_FOUND") throw error;
  }
  if (kind === "banners" && ids.length)
    products.splice(
      0,
      products.length,
      ...storage.sql
        .exec<{ id: string }>(
          `SELECT p.id FROM products p WHERE p.id IN (SELECT value FROM json_each(?)) AND ${buyable}`,
          JSON.stringify(ids),
        )
        .toArray()
        .map((row) => row.id),
    );
  let photoId = draft.photoId;
  if (kind === "collections" && !photoId)
    photoId =
      storage.sql
        .exec<{ id: string }>(
          "SELECT pp.media_id AS id FROM json_each(?) j JOIN product_photos pp ON pp.product_id=j.value WHERE j.value IN (SELECT value FROM json_each(?)) ORDER BY CAST(j.key AS INTEGER),pp.position LIMIT 1",
          JSON.stringify(ids),
          JSON.stringify(products),
        )
        .toArray()[0]?.id ?? null;
  const image = photoId
    ? storage.sql
        .exec<{ image: string }>(
          `SELECT ${materialPhotoJsonSql} AS image FROM media m WHERE m.id=? AND m.purpose='product' AND m.ready=1 AND (m.status='attached' OR (m.status='temp' AND m.owner=?)) AND (m.expires_at IS NULL OR m.expires_at>?)`,
          photoId,
          `seller:${actor}`,
          Date.now(),
        )
        .toArray()[0]?.image
    : null;
  if (photoId && !image) throw new ApiError("VALIDATION", "Фото недоступно");
  const material: Material = {
    ...draft,
    titleColor: draft.titleColor === undefined ? (before?.titleColor ?? null) : draft.titleColor,
    textColor: draft.textColor === undefined ? (before?.textColor ?? null) : draft.textColor,
    id: editId ?? "preview",
    kind,
    version: before?.version ?? 0,
    published: before?.published ?? false,
    expired: before?.expired ?? false,
    expiresAt: before?.expiresAt ?? null,
    targetName: target ? ("title" in target ? target.title : target.name) : "",
    status: before?.status ?? "Не опубликовано",
    productCount: ids.length,
    photo: documentImage(image ?? null, shop.id, env.media.MEDIA_PUBLIC_URL),
    resolvedPhotoId: photoId,
  };
  const home = readHomeMaterials(storage, shop.id, env.media.MEDIA_PUBLIC_URL);
  const list = kind === "banners" ? home.banners : home.collections;
  const index = list.findIndex((row) => row.id === editId);
  if (index >= 0) list[index] = material;
  else list.unshift(material);
  const document = readDocument(
    storage,
    { limit: 16, productIds: products.slice(0, 16).join(",") || "," },
    shop.id,
    undefined,
    env.media.MEDIA_PUBLIC_URL,
  );
  const offers = readLive(
    storage,
    document.items.flatMap((p) => p.variants.map((v) => v.id)),
    false,
    env.features.promotions,
  );
  const catalog = readDocument(storage, { limit: 16 }, shop.id, undefined, env.media.MEDIA_PUBLIC_URL);
  const catalogOffers = readLive(
    storage,
    catalog.items.flatMap((p) => p.variants.map((v) => v.id)),
    false,
    env.features.promotions,
  );
  return {
    catalog: { ...catalog, offers: catalogOffers },
    material,
    home,
    target,
    products: { ...document, items: products.flatMap((id) => document.items.filter((p) => p.id === id)), offers },
  };
}
