import { exports } from "cloudflare:workers";
import { ApiError } from "../../../src/shared/errors";
import type { AuthSecrets } from "../../auth/config";
import { telegramApi } from "../../auth/telegram-api";
import { staffBot, staffBotToken } from "./bot";

type Probe = {
  bot: string;
  sentAt: number;
  messageId?: number;
  send: string;
  quiet?: string;
  newSend?: string;
  newMessageId?: number;
  collapse?: string;
};
const trainingShop = "442f3b48-89e5-4309-b3f5-d21064cbd5e7";
const recordKey = (shop: string, actor: string) => `notification-probe:17a:${shop}:${actor}`;
export async function notificationProbe(
  env: Env & AuthSecrets,
  shop: string,
  actor: string,
  action: "create" | "check" | "read",
) {
  if (env.APP_ENV !== "demo" || shop !== trainingShop)
    throw new ApiError("FORBIDDEN", "Проверка доступна только в учебном demo-магазине");
  const bot = await staffBot(env.PLATFORM, shop);
  if (bot?.username !== "proverka_korzina_bot") throw new ApiError("FORBIDDEN", "Бот учебного магазина изменился");
  const target = await env.PLATFORM.withSession("first-primary")
    .prepare(
      `SELECT a.telegram_id AS chat FROM accounts a JOIN memberships m ON m.account_id=a.id WHERE a.id=? AND m.shop_id=? AND m.role='owner' AND m.revoked_at IS NULL AND EXISTS(SELECT 1 FROM staff_bot_chats c WHERE c.shop_id=m.shop_id AND c.account_id=a.id AND c.bot=?)`,
    )
    .bind(actor, shop, bot.id)
    .first<string>("chat");
  if (!target) throw new ApiError("FORBIDDEN", "Нужен подключённый Telegram владельца учебного магазина");
  const key = recordKey(shop, actor),
    saved = await env.PLATFORM.withSession("first-primary")
      .prepare("SELECT value FROM platform_settings WHERE key=?")
      .bind(key)
      .first<string>("value");
  const record: Probe = saved ? JSON.parse(saved) : { bot: bot.id, sentAt: Date.now(), send: "unknown" };
  if (action === "read") return saved ? record : null;
  if (record.bot !== bot.id) throw new ApiError("VERSION_CONFLICT", "Бот проверки изменился");
  const token = await staffBotToken(bot, shop, env);
  if (!token) throw new ApiError("AUTH_UNAVAILABLE", "Бот недоступен");
  const save = () =>
    env.PLATFORM.prepare("UPDATE platform_settings SET value=? WHERE key=?").bind(JSON.stringify(record), key).run();
  const keyboard = {
    inline_keyboard: [
      [
        { text: "Открыть магазин", web_app: { url: "https://demo.korzina.app/?shop=training-131-23c817fd" } },
        {
          text: "Открыть кабинет",
          web_app: { url: "https://demo.korzina.app/seller?shop=training-131-23c817fd&store=training-131-23c817fd" },
        },
      ],
    ],
  };
  if (action === "create") {
    if (saved) return record;
    const claim = await env.PLATFORM.prepare("INSERT OR IGNORE INTO platform_settings(key,value) VALUES(?,?)")
      .bind(key, JSON.stringify(record))
      .run();
    if (!claim.meta.changes) return record;
    try {
      const result = (await telegramApi(token, "sendMessage", {
        chat_id: target,
        text: "Проверка 17а · Это учебная карточка для проверки уведомлений через 48 часов.",
        reply_markup: keyboard,
      })) as { message_id: number; date: number };
      if (Number.isSafeInteger(result.message_id)) {
        record.messageId = result.message_id;
        record.sentAt = result.date * 1000;
        record.send = "sent";
        await exports.Shop.get(exports.Shop.idFromName(shop)).notificationTelegram({
          shopId: shop,
          telegramId: target,
          bot: bot.id,
        });
        await save();
      }
    } catch {
      /* An ambiguous send is terminal; do not send another probe. */
    }
    return record;
  }
  if (record.send !== "sent" || !record.messageId)
    throw new ApiError("VERSION_CONFLICT", "Отправка проверочной карточки не подтверждена");
  if (Date.now() <= record.sentAt + 48 * 3600000)
    throw new ApiError("VALIDATION", "Карточке ещё не исполнилось 48 часов");
  if (!record.quiet) {
    record.quiet = "unknown";
    await save();
    try {
      await telegramApi(token, "editMessageText", {
        chat_id: target,
        message_id: record.messageId,
        text: "Проверка 17а · Тихая правка карточки старше 48 часов.",
        reply_markup: keyboard,
      });
      record.quiet = "sent";
    } catch {
      record.quiet = "failed";
    }
    await save();
  }
  if (!record.newSend) {
    record.newSend = "unknown";
    await save();
    try {
      const result = (await telegramApi(token, "sendMessage", {
        chat_id: target,
        text: "Проверка 17а · Новая актуальная карточка со звуком.",
        disable_notification: false,
        reply_markup: keyboard,
      })) as { message_id: number };
      if (Number.isSafeInteger(result.message_id)) {
        record.newSend = "sent";
        record.newMessageId = result.message_id;
        await save();
      }
    } catch {
      /* Unknown sends are not retried. */
    }
  }
  if (record.newSend === "sent" && !record.collapse) {
    record.collapse = "unknown";
    await save();
    try {
      await telegramApi(token, "editMessageText", {
        chat_id: target,
        message_id: record.messageId,
        text: "Проверка 17а · обновление ниже",
        reply_markup: { inline_keyboard: [] },
      });
      record.collapse = "sent";
    } catch {
      record.collapse = "failed";
    }
    await save();
  }
  return record;
}
