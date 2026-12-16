import type { Material, MaterialKind } from "../../../src/shared/contracts/materials";
import { bannerBackground } from "../../../src/shared/contracts/materials";
import { ApiError } from "../../../src/shared/errors";
import { readHomeSections } from "../../shop/home-sections";
import { documentImage } from "../catalog/images";
import { materialPhotoJsonSql } from "./photos";

export const buyable = "p.published=1 AND p.visible=1 AND p.available_price IS NOT NULL";
const countSql = (alias: string) =>
  `(SELECT count(*) FROM collection_products cp JOIN products p ON p.id=cp.product_id WHERE cp.collection_id=${alias}.id AND ${buyable})`;
const autoPhoto = `(SELECT pp.media_id FROM collection_products cp JOIN products p ON p.id=cp.product_id
 JOIN product_photos pp ON pp.product_id=p.id JOIN media mi ON mi.id=pp.media_id AND mi.ready=1 AND mi.status='attached'
 WHERE cp.collection_id=a.id AND ${buyable} ORDER BY cp.position,pp.position LIMIT 1)`;
export const materialSelect = `SELECT a.*, (SELECT count(*) FROM collection_products cp WHERE cp.collection_id=a.id) AS total,
 ${countSql("a")} AS available,
 (SELECT json_group_array(product_id) FROM (SELECT product_id FROM collection_products WHERE collection_id=a.id ORDER BY position)) AS product_ids,
 (SELECT name FROM products WHERE id=a.target_id) AS product_name,
 (SELECT CASE WHEN ${buyable} THEN 1 ELSE 0 END FROM products p WHERE p.id=a.target_id) AS product_available,
 (SELECT json_extract(data,'$.title') FROM materials WHERE id=a.target_id AND kind='collections') AS collection_name,
 (SELECT published AND ${countSql("t")}>0 FROM materials t WHERE t.id=a.target_id AND t.kind='collections') AS collection_available,
 (SELECT ${materialPhotoJsonSql} FROM media m WHERE m.id=coalesce(a.photo_id,CASE WHEN a.kind='collections' THEN ${autoPhoto} END)
 AND m.status='attached' AND m.ready=1) AS image
 FROM materials a`;
export type MaterialRow = {
  id: string;
  kind: MaterialKind;
  data: string;
  photo_id: string | null;
  target_id: string | null;
  target_name: string;
  published: number;
  expires_at: number | null;
  expired: number;
  version: number;
  position: number;
  total: number;
  available: number;
  product_ids: string;
  image: string | null;
  product_name: string | null;
  product_available: number | null;
  collection_name: string | null;
  collection_available: number | null;
};

export function materialOf(row: MaterialRow, shopId: string, now = Date.now(), origin = ""): Material {
  const data = JSON.parse(row.data) as Material;
  const expired = !!row.expired || (row.expires_at !== null && row.expires_at <= now);
  let status = "Показывается";
  if (!row.published) status = "Скрыт";
  else if (row.kind === "banners" && expired) status = "Срок показа закончился";
  else if (
    (data.action === "product" && row.product_available === null) ||
    (data.action === "collection" && row.collection_available === null)
  )
    status = "Не показывается: товар или подборка удалены";
  else if (data.action === "product" && !row.product_available) status = "Не показывается: товар нельзя купить";
  else if (
    (row.kind === "collections" && !row.available) ||
    (data.action === "collection" && !row.collection_available)
  )
    status = "Не показывается: подборка скрыта или пуста";
  return {
    ...data,
    titleColor: data.titleColor ?? null,
    textColor: data.textColor ?? null,
    bannerBackground: bannerBackground.safeParse(data.bannerBackground).data ?? "white",
    id: row.id,
    kind: row.kind,
    photoId: row.photo_id,
    targetId: row.target_id,
    products: row.kind === "collections" ? JSON.parse(row.product_ids) : [],
    version: row.version,
    published: !!row.published,
    expiresAt: row.expires_at,
    expired,
    targetName: row.product_name ?? row.collection_name ?? row.target_name,
    status,
    productCount: row.total,
    photo: documentImage(row.image, shopId, origin),
    resolvedPhotoId: row.image ? (JSON.parse(row.image) as { id: string }).id : null,
  };
}
export function readMaterial(
  storage: DurableObjectStorage,
  shopId: string,
  kind: MaterialKind,
  id: string,
  publicOnly = false,
  origin = "",
) {
  const row = storage.sql.exec<MaterialRow>(`${materialSelect} WHERE a.kind=? AND a.id=?`, kind, id).toArray()[0];
  if (!row) throw new ApiError("NOT_FOUND", "Материал недоступен");
  const material = materialOf(row, shopId, Date.now(), origin);
  return publicOnly ? { ...material, products: [], productCount: row.available } : material;
}
export function orderVersion(storage: DurableObjectStorage, kind: MaterialKind) {
  return storage.sql.exec<{ version: number }>("SELECT version FROM material_orders WHERE kind=?", kind).one().version;
}
function pageCursor(cursor: string, scope: string, version: number | string) {
  try {
    const value = JSON.parse(atob(cursor)) as { scope: string; version: number | string; position: number; id: string };
    if (value.scope !== scope || !Number.isSafeInteger(value.position) || typeof value.id !== "string") throw 0;
    if (value.version !== version) throw new ApiError("VERSION_CONFLICT", "Порядок изменился. Обновите список");
    return value;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("VALIDATION", "Некорректная страница");
  }
}
export function readMaterials(
  storage: DurableObjectStorage,
  shopId: string,
  kind: MaterialKind,
  cursor?: string,
  publicOnly = false,
  origin = "",
) {
  const version = orderVersion(storage, kind);
  const scope = `${shopId}:${kind}:${publicOnly}`;
  const revision = publicOnly
    ? storage.sql
        .exec<{ version: number; selection: number }>(
          "SELECT version,selection_version AS selection FROM catalog_state WHERE id=1",
        )
        .one()
    : undefined;
  const cursorVersion = revision ? `${version}:${revision.version}:${revision.selection}` : version;
  const previous = cursor ? pageCursor(cursor, scope, cursorVersion) : undefined;
  const params: SqlStorageValue[] = [kind];
  let where = "a.kind=?";
  if (previous) {
    where += " AND (a.position,a.id)>(?,?)";
    params.push(previous.position, previous.id);
  }
  if (publicOnly) {
    // Availability is applied before pagination; hidden materials never enter a public response.
    where += ` AND a.published=1 AND ${countSql("a")}>0`;
  }
  const rows = storage.sql
    .exec<MaterialRow>(`${materialSelect} WHERE ${where} ORDER BY a.position,a.id LIMIT 51`, ...params)
    .toArray();
  const current = rows.slice(0, 50),
    last = current.at(-1);
  return {
    items: current.map((row) => {
      const material = materialOf(row, shopId, Date.now(), origin);
      return publicOnly ? { ...material, products: [], productCount: row.available } : material;
    }),
    orderVersion: version,
    next:
      rows.length > 50 && last
        ? btoa(JSON.stringify({ scope, version: cursorVersion, position: last.position, id: last.id }))
        : null,
  };
}
export function readHomeMaterials(storage: DurableObjectStorage, shopId: string, origin = "") {
  const banners = storage.sql
    .exec<MaterialRow>(
      `${materialSelect} WHERE a.kind='banners' AND a.published=1 AND a.expired=0 AND (a.expires_at IS NULL OR a.expires_at>?) ORDER BY a.position,a.id LIMIT 5`,
      Date.now(),
    )
    .toArray()
    .map((row) => materialOf(row, shopId, Date.now(), origin))
    .filter((row) => row.status === "Показывается");
  const collections = readHomeSections(storage).collections
    ? readMaterials(storage, shopId, "collections", undefined, true, origin)
    : { items: [], next: null };
  return { banners, collections: collections.items, next: collections.next, serverNow: Date.now() };
}

export function materialLinks(storage: DurableObjectStorage, targetId: string) {
  const links = storage.sql
    .exec<{ id: string; title: string; version: number }>(
      "SELECT id,CASE WHEN json_extract(data,'$.bannerView')='image' THEN 'Баннер без текста' ELSE json_extract(data,'$.title') END AS title,version FROM materials WHERE kind='banners' AND target_id=? ORDER BY id",
      targetId,
    )
    .toArray();
  return { links, linksVersion: JSON.stringify(links.map((row) => [row.id, row.version])) };
}
export function confirmMaterialLinks(storage: DurableObjectStorage, targetId: string, confirmed?: string) {
  const current = materialLinks(storage, targetId);
  if (current.links.length && current.linksVersion !== confirmed)
    throw new ApiError("VERSION_CONFLICT", "Связи изменились. Подтвердите действие", current);
}
export function productMaterialLinks(storage: DurableObjectStorage, ids: string[]) {
  const rows = storage.sql
    .exec<{ id: string; title: string; version: number; target: string }>(
      "SELECT id,CASE WHEN json_extract(data,'$.bannerView')='image' THEN 'Баннер без текста' ELSE json_extract(data,'$.title') END AS title,version,target_id AS target FROM materials WHERE kind='banners' AND target_id IN (SELECT value FROM json_each(?)) ORDER BY id",
      JSON.stringify(ids),
    )
    .toArray();
  return Object.fromEntries(
    ids.map((id) => {
      const links = rows.filter((row) => row.target === id).map(({ target: _target, ...row }) => row);
      return [id, { links, linksVersion: JSON.stringify(links.map((row) => [row.id, row.version])) }];
    }),
  );
}
