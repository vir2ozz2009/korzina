import { Hono } from "hono";
import type { AuthSecrets } from "../auth/config";
import { expireSalePauses, nextSaleDeadline } from "../modules/catalog/sale-pause";
import { notificationAction } from "../modules/seller-orders/notification-actions";
import { readFeatures } from "../platform/features";
import { staffBot } from "../platform/team/bot";
import type { ShopEnv } from "./env";
import { handleShopRequest, type ShopRequestState } from "./request";
import { scheduleSaleDeadline } from "./sale-deadline";
export type NotificationTelegramInput = { shopId: string; telegramId: string; bot: string; token?: string };
export async function handleNotificationTelegram(
  ctx: DurableObjectState,
  env: Env & AuthSecrets,
  state: ShopRequestState,
  { shopId, telegramId, bot, token }: NotificationTelegramInput,
) {
  if (!ctx.exports.Shop.idFromName(shopId).equals(ctx.id) || !/^[1-9][0-9]{0,15}$/.test(telegramId))
    return "Недостаточно прав";
  if ((await staffBot(env.PLATFORM, shopId))?.id !== bot) return "Недостаточно прав";
  ctx.storage.sql.exec(
    "INSERT INTO notification_channels(bot,customer,available) VALUES(?,?,1) ON CONFLICT(bot,customer) DO UPDATE SET available=1",
    bot,
    `telegram:${telegramId}`,
  );
  if (!token) return "";
  const shop = await env.PLATFORM.withSession("first-primary")
    .prepare("SELECT id,slug,name,status,plan,created_at AS createdAt,time_zone AS timeZone FROM shops WHERE id=?")
    .bind(shopId)
    .first();
  if (!shop) return "Недостаточно прав";
  const features = await readFeatures(env.PLATFORM, shopId);
  let result = "Не удалось выполнить. Откройте заказ";
  const router = new Hono<ShopEnv>().get("/notification-action", async (c) => {
    result = await notificationAction(c.env, telegramId, bot, token);
    return c.json({ ok: true });
  });
  await handleShopRequest(
    new Request("https://internal/notification-action", {
      headers: { "x-korzina-shop": encodeURIComponent(JSON.stringify({ ...shop, features })) },
    }),
    ctx,
    env,
    router,
    state,
    {
      expireSales: () => {
        expireSalePauses(ctx.storage, Date.now());
      },
      orderPlaced: () => {},
      refreshSaleDeadline: (storage) => scheduleSaleDeadline(storage, nextSaleDeadline(storage)),
    },
  );
  return result;
}
