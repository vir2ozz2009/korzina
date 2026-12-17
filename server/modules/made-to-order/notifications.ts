import type { AuthSecrets } from "../../auth/config";
import { TelegramRequestError, telegramApi } from "../../auth/telegram-api";
import { notificationOrigin } from "../../platform/storefront-url";
import { staffBot, staffBotToken } from "../../platform/team/bot";
import { staffRecipients } from "../../platform/team/notifications";

type Delivery = {
  outcome: string | null;
  id: string;
  recipient: string;
  kind: string;
  source: string;
  details: string;
  attempts: number;
  created_at: number;
};
export async function scheduleProductMessages(storage: DurableObjectStorage, now = Date.now()) {
  const due = storage.sql
    .exec<{ due: number | null }>(
      "SELECT min(due) AS due FROM (SELECT min(due_at) AS due FROM product_messages_outbox WHERE outcome IS NULL UNION ALL SELECT min(created_at)+2592000000 AS due FROM product_messages_outbox WHERE outcome IS NOT NULL)",
    )
    .one().due;
  if (due === null) return;
  const alarm = await storage.getAlarm();
  const next = Math.max(now + 1000, due);
  if (alarm === null || alarm > next) await storage.setAlarm(next);
}
export async function sendProductMessages(
  storage: DurableObjectStorage,
  env: Env & AuthSecrets,
  shop: string,
  now = Date.now(),
) {
  const rows = storage.sql
    .exec<Delivery>(
      "SELECT * FROM product_messages_outbox WHERE (outcome IS NULL AND due_at<=?) OR (outcome IS NOT NULL AND created_at<=?) ORDER BY due_at LIMIT 20",
      now,
      now - 30 * 86400000,
    )
    .toArray();
  if (!rows.length) return;
  const bot = await staffBot(env.PLATFORM, shop);
  const token = await staffBotToken(bot, shop, env);
  for (const row of rows) {
    if (row.outcome !== null) {
      storage.sql.exec("DELETE FROM product_messages_outbox WHERE id=? AND recipient=?", row.id, row.recipient);
      continue;
    }
    const finish = (outcome: string) =>
      storage.sql.exec(
        "UPDATE product_messages_outbox SET outcome=? WHERE id=? AND recipient=?",
        outcome,
        row.id,
        row.recipient,
      );
    if (!bot || !token || row.created_at + 86_400_000 < now) {
      finish("failed");
      continue;
    }
    if (row.recipient === "*") {
      const recipients = await staffRecipients(env.PLATFORM, shop, bot.id, undefined, "messages");
      storage.transactionSync(() => {
        for (const recipient of recipients)
          storage.sql.exec(
            `INSERT OR IGNORE INTO product_messages_outbox(id,recipient,kind,source,details,due_at,created_at)
          VALUES(?,?,?,?,?,?,?)`,
            row.id,
            `staff:${recipient}`,
            row.kind,
            row.source,
            row.details,
            now,
            row.created_at,
          );
        finish("expanded");
      });
      continue;
    }
    const seller = row.recipient.startsWith("staff:");
    const chat = /^(?:staff|telegram):(\d+)$/u.exec(row.recipient)?.[1];
    if (!chat) {
      finish("failed");
      continue;
    }
    if ((await staffBot(env.PLATFORM, shop))?.id !== bot.id) continue;
    if (seller) {
      if (!(await staffRecipients(env.PLATFORM, shop, bot.id, chat, "messages")).includes(chat)) {
        finish("failed");
        continue;
      }
    } else if (
      !storage.sql
        .exec("SELECT 1 FROM notification_channels WHERE bot=? AND customer=? AND available=1", bot.id, row.recipient)
        .toArray().length
    ) {
      finish("failed");
      continue;
    }
    const details = JSON.parse(row.details) as {
      name: string;
      unit?: string;
      productId?: string;
      first?: number;
      offer?: number;
      event?: string;
      text?: string;
      order?: number;
      seller?: number;
    };
    if (
      row.kind === "restock" &&
      !storage.sql
        .exec(
          `SELECT 1 FROM variants WHERE id=? AND visible=1 AND product_available=1
      AND NOT made_to_order AND NOT product_paused AND sale_pause IS NULL AND (stock IS NULL OR stock>0)`,
          row.source,
        )
        .toArray().length
    ) {
      finish("superseded");
      continue;
    }
    const link = new URL(`/api/platform/storefront/${encodeURIComponent(shop)}`, notificationOrigin(env.APP_ENV));
    if (row.kind === "restock") {
      link.searchParams.set("product", details.productId ?? "");
      link.searchParams.set("variant", row.source);
    } else {
      link.searchParams.set("application", row.source);
      if (seller) link.searchParams.set("destination", "seller");
    }
    const name = await env.PLATFORM.withSession("first-primary")
      .prepare("SELECT name FROM shops WHERE id=?")
      .bind(shop)
      .first<string>("name");
    const snippet = Array.from(details.text || "Фото");
    const text =
      `${name ?? "Магазин"}\n` +
      (row.kind === "restock"
        ? `Привезли: ${details.name}${details.unit ? `\n${details.unit}` : ""}`
        : details.event === "ordered"
          ? `Оформлен заказ №${details.order}`
          : details.event === "closed"
            ? `${details.seller ? "Заявка отменена" : "Заявка закрыта"}: ${details.name}`
            : details.event === "cancelled"
              ? `Заявка отменена: ${details.name}`
              : details.offer
                ? `Предложение цены: ${details.name}`
                : `💬 ${details.first ? "Новая заявка" : "Сообщение по заявке"}: ${details.name}\n${snippet.slice(0, 200).join("")}${snippet.length > 200 ? "…" : ""}`);
    // Claim before I/O: an unknown network outcome is never automatically retried.
    if (
      !storage.sql.exec(
        "UPDATE product_messages_outbox SET outcome='unknown' WHERE id=? AND recipient=? AND outcome IS NULL",
        row.id,
        row.recipient,
      ).rowsWritten
    )
      continue;
    try {
      const result = (await telegramApi(token, "sendMessage", {
        chat_id: chat,
        text,
        reply_markup: {
          inline_keyboard: [
            [
              row.kind === "restock"
                ? { text: "Открыть товар", web_app: { url: link.toString() } }
                : { text: "Открыть заявку", web_app: { url: link.toString() } },
            ],
          ],
        },
      })) as { message_id?: number };
      if (Number.isSafeInteger(result?.message_id)) finish("sent");
    } catch (error) {
      if (error instanceof TelegramRequestError) {
        if (error.retryable && row.attempts < 7)
          storage.sql.exec(
            `UPDATE product_messages_outbox SET outcome=NULL,attempts=attempts+1,due_at=? WHERE id=? AND recipient=?`,
            now + Math.max(error.retryAfterMs, Math.min(3_600_000, 10_000 * 2 ** row.attempts)),
            row.id,
            row.recipient,
          );
        else if (error.permanent) {
          finish("failed");
          if (!seller && error.failure.httpStatus === 403)
            storage.sql.exec(
              "UPDATE notification_channels SET available=0 WHERE bot=? AND customer=?",
              bot.id,
              row.recipient,
            );
        }
      }
    }
  }
  await scheduleProductMessages(storage, now);
}
