import { type BroadcastInput, broadcastText } from "../../../src/shared/contracts/broadcasts";
import { ApiError } from "../../../src/shared/errors";
import type { Seller } from "../../auth/roles";
import { notificationOrigin, storefrontUrl } from "../../platform/storefront-url";
import type { ShopEnv } from "../../shop/env";
import { assertRead } from "../media/access";
import { mediaPrefix } from "../media/objects";
import { findMedia } from "../media/service";

export type BroadcastMessage = BroadcastInput & { url: string; photo: string | null };
export function snapshotMessage(env: ShopEnv["Bindings"], seller: Seller, input: BroadcastInput): BroadcastMessage {
  const { storage } = env;
  if (
    input.productId &&
    !storage.sql
      .exec(
        `SELECT 1 FROM products p JOIN categories c ON c.id=p.category_id
    LEFT JOIN brands b ON b.id=p.brand_id WHERE p.id=? AND p.visible=1 AND p.published=1 AND c.visible=1
    AND (b.id IS NULL OR b.visible=1) AND EXISTS(SELECT 1 FROM variants v WHERE v.product_id=p.id AND v.visible=1)`,
        input.productId,
      )
      .toArray().length
  )
    throw new ApiError("VALIDATION", "Товар больше недоступен. Выберите другой.");
  let photo: string | null = null;
  if (input.photoId) {
    const record = findMedia(env, input.photoId);
    assertRead({ id: `seller:${seller.accountId}`, seller }, record);
    if (record.purpose !== "broadcast" || !record.mime.startsWith("image/"))
      throw new ApiError("VALIDATION", "Выберите фото сообщения");
    const origin = env.media.MEDIA_PUBLIC_URL;
    if (!origin) throw new ApiError("VALIDATION", "Фото временно недоступно");
    photo = `${origin.replace(/\/$/, "")}/${mediaPrefix(env.shop.id, record.id)}original.webp`;
  }
  const url = new URL(storefrontUrl(notificationOrigin(env.appEnv ?? "demo"), env.appEnv ?? "demo", env.shop.slug));
  if (input.productId) url.pathname = `/p/${encodeURIComponent(input.productId)}`;
  return { ...input, photo, url: url.href };
}
export function telegramBroadcast(message: BroadcastMessage, chat: string) {
  const text = broadcastText(message);
  const entities = message.title ? [{ type: "bold", offset: 0, length: message.title.length }] : [];
  return {
    method: message.photo ? "sendPhoto" : "sendMessage",
    body: {
      chat_id: chat,
      ...(message.photo
        ? { photo: message.photo, caption: text, caption_entities: entities }
        : { text, entities, link_preview_options: { is_disabled: true } }),
      reply_markup: {
        inline_keyboard: [
          [{ text: message.productId ? "Открыть товар" : "Открыть магазин", web_app: { url: message.url } }],
        ],
      },
    },
  };
}
