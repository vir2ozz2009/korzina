import type { MaterialCommand, MaterialKind, MaterialSave } from "../../../src/shared/contracts/materials";
import { calendarDate, defaultShopTimeZone, shopDayStart } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import { bannerTextFits } from "../../../src/shared/material-text";
import type { ShopEnv } from "../../shop/env";
import { retireUnusedPhotos } from "../seller-catalog/photos";
import { buyable, confirmMaterialLinks, orderVersion, readMaterial } from "./read";

type Shop = ShopEnv["Bindings"];
const invalid = (message: string, field: string): never => {
  throw new ApiError("VALIDATION", message, { field });
};
function version(actual: number, expected?: number) {
  if (actual !== expected) throw new ApiError("VERSION_CONFLICT", "Данные изменились. Обновите запись");
}
export function saveMaterial(env: Shop, actor: string, kind: MaterialKind, input: MaterialSave, editId?: string) {
  const { storage, shop } = env;
  const before = editId ? readMaterial(storage, shop.id, kind, editId) : undefined;
  if (before) version(before.version, input.expectedVersion);
  else if (input.expectedVersion !== undefined) invalid("Новый материал ещё не сохранён", "title");
  if (!input.title && !(kind === "banners" && input.bannerView === "image"))
    invalid(kind === "banners" ? "Введите заголовок" : "Введите название", "title");
  const id = editId ?? crypto.randomUUID();
  let targetName = "";
  const data = {
    ...input,
    titleColor: input.titleColor === undefined ? (before?.titleColor ?? null) : input.titleColor,
    textColor: input.textColor === undefined ? (before?.textColor ?? null) : input.textColor,
    products: kind === "collections" ? input.products : [],
    action: kind === "collections" ? ("none" as const) : input.action,
    targetId: kind === "banners" && input.action !== "none" ? input.targetId : null,
  };
  if (kind === "collections") {
    const found = storage.sql
      .exec<{ id: string }>(
        "SELECT id FROM products WHERE id IN (SELECT value FROM json_each(?))",
        JSON.stringify(input.products),
      )
      .toArray();
    if (found.length !== input.products.length)
      throw new ApiError("VERSION_CONFLICT", "Состав изменился. Обновите запись");
    if (
      input.publish &&
      !storage.sql
        .exec(
          `SELECT 1 FROM products p WHERE p.id IN (SELECT value FROM json_each(?)) AND ${buyable} LIMIT 1`,
          JSON.stringify(input.products),
        )
        .toArray().length
    )
      invalid("Добавьте товар, который можно купить", "products");
  } else if (data.action !== "none") {
    const target = data.targetId
      ? storage.sql
          .exec<{ name: string }>(
            data.action === "product"
              ? "SELECT name FROM products WHERE id=?"
              : "SELECT json_extract(data,'$.title') AS name FROM materials WHERE id=? AND kind='collections'",
            data.targetId,
          )
          .toArray()[0]
      : undefined;
    if (target) targetName = target.name;
    else if (input.publish || (data.targetId && (data.targetId !== before?.targetId || data.action !== before?.action)))
      invalid("Выберите назначение", "targetId");
    else targetName = before?.targetName ?? "";
  }
  if (input.photoId) {
    const photo = storage.sql
      .exec<{ owner: string; status: string }>(
        "SELECT owner,status FROM media WHERE id=? AND purpose='product' AND ready=1 AND status IN ('temp','attached') AND (expires_at IS NULL OR expires_at>?)",
        input.photoId,
        Date.now(),
      )
      .toArray()[0];
    if (!photo || (photo.status === "temp" && photo.owner !== `seller:${actor}`)) invalid("Фото недоступно", "photoId");
  }
  if (kind === "banners" && input.publish && input.bannerView === "image" && !input.photoId)
    invalid("Добавьте фото", "photoId");
  if (kind === "banners" && input.publish && !bannerTextFits(input))
    invalid("Текст не помещается — сократите", "title");
  const now = Date.now(),
    zone = env.timeZone ?? defaultShopTimeZone;
  let expiresAt = before?.expiresAt ?? null;
  if (input.endDate !== (before?.endDate ?? null)) {
    if (input.endDate && new Date(`${input.endDate}T00:00:00Z`).toISOString().slice(0, 10) !== input.endDate)
      invalid("Проверьте дату", "endDate");
    expiresAt = input.endDate ? shopDayStart(calendarDate(input.endDate, 1), zone) : null;
  }
  if (input.publish && expiresAt !== null && expiresAt <= now)
    invalid("Выберите сегодняшнюю или будущую дату", "endDate");
  const expired = input.publish ? false : (before?.expired ?? false);
  const published = input.publish || (before?.published ?? false);
  if (kind === "banners" && published && !expired && (expiresAt === null || expiresAt > now)) {
    const occupied = storage.sql
      .exec<{ count: number }>(
        "SELECT count(*) AS count FROM materials WHERE kind='banners' AND published=1 AND expired=0 AND (expires_at IS NULL OR expires_at>?) AND id<>?",
        now,
        id,
      )
      .one().count;
    if (occupied >= 5) invalid("Уже опубликовано 5 баннеров", "publish");
  }
  if (input.photoId) storage.sql.exec("UPDATE media SET status='attached',expires_at=NULL WHERE id=?", input.photoId);
  if (before)
    storage.sql.exec(
      "UPDATE materials SET data=?,photo_id=?,target_id=?,target_name=?,published=?,expires_at=?,expired=?,version=version+1 WHERE id=?",
      JSON.stringify(data),
      input.photoId,
      data.targetId,
      targetName,
      Number(published),
      expiresAt,
      Number(expired),
      id,
    );
  else {
    storage.sql.exec(
      "INSERT INTO materials(id,kind,data,photo_id,target_id,target_name,published,expires_at,expired,position) VALUES (?,?,?,?,?,?,?,?,?,coalesce((SELECT min(position)-1 FROM materials WHERE kind=?),0))",
      id,
      kind,
      JSON.stringify(data),
      input.photoId,
      data.targetId,
      targetName,
      Number(published),
      expiresAt,
      Number(expired),
      kind,
    );
    storage.sql.exec("UPDATE material_orders SET version=version+1 WHERE kind=?", kind);
  }
  if (kind === "collections") {
    storage.sql.exec("DELETE FROM collection_products WHERE collection_id=?", id);
    storage.sql.exec(
      "INSERT INTO collection_products(collection_id,product_id,position) SELECT ?,value,CAST(key AS INTEGER) FROM json_each(?)",
      id,
      JSON.stringify(input.products),
    );
  }
  if (before?.photoId && before.photoId !== input.photoId) retireUnusedPhotos(storage, [before.photoId]);
  storage.sql.exec("UPDATE catalog_state SET version=version+1 WHERE id=1");
  return readMaterial(storage, shop.id, kind, id, false, env.media.MEDIA_PUBLIC_URL);
}
export function changeMaterial(env: Shop, kind: MaterialKind, id: string, input: MaterialCommand, remove: boolean) {
  const before = readMaterial(env.storage, env.shop.id, kind, id);
  version(before.version, input.expectedVersion);
  if (kind === "collections") confirmMaterialLinks(env.storage, id, input.linksVersion);
  if (remove) {
    if (kind === "collections")
      env.storage.sql.exec("UPDATE materials SET target_name=? WHERE target_id=? AND kind='banners'", before.title, id);
    env.storage.sql.exec("DELETE FROM materials WHERE id=?", id);
    env.storage.sql.exec("UPDATE material_orders SET version=version+1 WHERE kind=?", kind);
    if (before.photoId) retireUnusedPhotos(env.storage, [before.photoId]);
  } else env.storage.sql.exec("UPDATE materials SET published=0,version=version+1 WHERE id=?", id);
  env.storage.sql.exec("UPDATE catalog_state SET version=version+1 WHERE id=1");
  return { ok: true };
}
export function moveMaterial(
  env: Shop,
  kind: MaterialKind,
  input: { expectedVersion: number } & (
    | { id: string; beforeId: string | null }
    | { moves: { id: string; beforeId: string | null }[] }
  ),
) {
  const { storage } = env;
  version(orderVersion(storage, kind), input.expectedVersion);
  const moves = "moves" in input ? input.moves : [input];
  for (const move of moves) {
    const current = storage.sql
      .exec<{ position: number }>("SELECT position FROM materials WHERE kind=? AND id=?", kind, move.id)
      .toArray()[0];
    const target = move.beforeId
      ? storage.sql
          .exec<{ position: number }>("SELECT position FROM materials WHERE kind=? AND id=?", kind, move.beforeId)
          .toArray()[0]
      : storage.sql
          .exec<{ position: number }>(
            "SELECT coalesce(max(position),0)+1 AS position FROM materials WHERE kind=?",
            kind,
          )
          .one();
    if (!current || !target) invalid("Материал недоступен", "id");
    if (move.id === move.beforeId) invalid("Выберите другое место", "beforeId");
    const down = current.position < target.position;
    if (down)
      storage.sql.exec(
        "UPDATE materials SET position=position-1 WHERE kind=? AND position>? AND position<?",
        kind,
        current.position,
        target.position,
      );
    else
      storage.sql.exec(
        "UPDATE materials SET position=position+1 WHERE kind=? AND position>=? AND position<?",
        kind,
        target.position,
        current.position,
      );
    storage.sql.exec(
      "UPDATE materials SET position=? WHERE id=?",
      down ? target.position - 1 : target.position,
      move.id,
    );
  }
  storage.sql.exec("UPDATE material_orders SET version=version+1 WHERE kind=?", kind);
  storage.sql.exec("UPDATE catalog_state SET version=version+1 WHERE id=1");
  return { orderVersion: orderVersion(storage, kind) };
}
