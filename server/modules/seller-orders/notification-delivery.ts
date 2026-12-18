import type { AuthSecrets } from "../../auth/config";
import { TelegramRequestError, telegramApi } from "../../auth/telegram-api";
import { staffBot } from "../../platform/team/bot";
import { staffRecipientPermissions, staffRecipients } from "../../platform/team/notifications";
import { ensureLegacyNotification } from "./notification-compatibility";
import { type Delivery, type NotificationBody, rowFor, notificationSide as side, topicFor } from "./notification-model";
import { reminderCurrent } from "./notification-reminders";
export async function deliverNotification(
  storage: DurableObjectStorage,
  env: Env & AuthSecrets,
  shop: string,
  bot: { id: string },
  token: string,
  accepted: Delivery[],
  event: Delivery,
  body: NotificationBody,
  now: number,
  permissions: string[],
) {
  const started = Date.now();
  if ((await staffBot(env.PLATFORM, shop))?.id !== bot.id) return;
  if (
    side(event) === "seller" &&
    JSON.stringify(await staffRecipientPermissions(env.PLATFORM, shop, bot.id, event.chat)) !==
      JSON.stringify(permissions)
  )
    return;
  for (const notice of accepted.filter((notice) => notice.kind.startsWith("reminder.") && !notice.recipient)) {
    if (!(await staffRecipients(env.PLATFORM, shop, bot.id, event.chat, topicFor(notice))).includes(event.chat)) return;
  }
  const checkedAt = now + Math.max(0, Date.now() - started);
  if (!accepted.every((notice) => reminderCurrent(storage, notice, checkedAt))) return;
  if (event.kind === "reminder.morning") {
    const row = rowFor(storage, event.order_number ?? 0);
    if (row?.customer !== `telegram:${event.chat}` || !JSON.parse(row.snapshot).telegramLinked) return;
  }
  if (event.order_number && side(event) !== "regular" && rowFor(storage, event.order_number)?.version !== body.revision)
    return;
  const sql = storage.sql,
    recipient = event.chat,
    kind = side(event);
  const card =
    event.order_number && kind !== "regular"
      ? sql
          .exec<{ message_id: number; revision: number }>(
            "SELECT message_id,revision FROM notification_cards WHERE bot=? AND order_number=? AND recipient=? AND side=?",
            bot.id,
            event.order_number,
            recipient,
            kind,
          )
          .toArray()[0]
      : undefined;
  const editOnly = accepted.every((notice) => notice.editOnly);
  // Never fall back to sendMessage, including after a retry or a removed card.
  if (editOnly && !card) {
    for (const e of accepted)
      sql.exec(
        "UPDATE workday_notice_delivery SET outcome='revoked',reason='Собственное действие' WHERE event=? AND recipient=? AND (outcome IS NULL OR outcome='queued')",
        e.id,
        recipient,
      );
    return;
  }
  const edit = !!card && (editOnly || (!body.sound && !body.newCard));
  if (edit && card.revision > body.revision) {
    for (const e of accepted)
      sql.exec(
        "UPDATE workday_notice_delivery SET outcome='superseded' WHERE event=? AND recipient=? AND (outcome IS NULL OR outcome='queued')",
        e.id,
        recipient,
      );
    return;
  }
  const operation = edit ? "editMessageText" : "sendMessage";
  const claimed = storage.transactionSync(() =>
    accepted.filter(
      (e) =>
        sql.exec(
          `UPDATE workday_notice_delivery SET outcome='unknown',modern_claim=modern_claim+1,operation=?,bot=? WHERE event=? AND recipient=?
           AND (outcome IS NULL OR outcome='queued' OR (? AND outcome='revoked' AND reason='Собственное действие'))`,
          operation,
          bot.id,
          e.id,
          recipient,
          +(edit && !!e.editOnly),
        ).rowsWritten,
    ),
  );
  if (!claimed.length) return;
  try {
    const result = (await telegramApi(token, operation, {
      chat_id: recipient,
      text: body.text,
      reply_markup: body.reply_markup,
      ...(edit ? { message_id: card.message_id } : { disable_notification: !body.sound }),
    })) as { message_id?: number };
    const message = edit ? card.message_id : result?.message_id;
    if (!Number.isSafeInteger(message)) return;
    storage.transactionSync(() => {
      for (const e of claimed)
        sql.exec(
          "UPDATE workday_notice_delivery SET outcome='sent',reason=NULL WHERE event=? AND recipient=?",
          e.id,
          recipient,
        );
      if (event.order_number && kind !== "regular")
        sql.exec(
          "INSERT INTO notification_cards(bot,order_number,recipient,side,message_id,revision) VALUES(?,?,?,?,?,?) ON CONFLICT(bot,order_number,recipient,side) DO UPDATE SET message_id=excluded.message_id,revision=excluded.revision,collapse_outcome=NULL",
          bot.id,
          event.order_number,
          recipient,
          kind,
          message,
          body.revision,
        );
      sql.exec(
        "INSERT INTO notification_channels(bot,customer,available) VALUES(?,?,1) ON CONFLICT(bot,customer) DO UPDATE SET available=1",
        bot.id,
        `telegram:${recipient}`,
      );
    });
    // Collapse only after a confirmed new message. Its failure never changes the send outcome.
    if (card && !edit && event.order_number) {
      let outcome = "sent";
      try {
        await telegramApi(token, "editMessageText", {
          chat_id: recipient,
          message_id: card.message_id,
          text: `Заказ №${event.order_number} · обновление ниже`,
          reply_markup: { inline_keyboard: [] },
        });
      } catch {
        outcome = "failed";
      }
      sql.exec(
        "UPDATE notification_cards SET collapse_outcome=? WHERE bot=? AND order_number=? AND recipient=? AND side=?",
        outcome,
        bot.id,
        event.order_number,
        recipient,
        kind,
      );
    }
  } catch (error) {
    const known = error instanceof TelegramRequestError;
    if (edit && known && error.telegram.description === "Bad Request: message is not modified") {
      for (const e of claimed)
        sql.exec(
          "UPDATE workday_notice_delivery SET outcome='sent',reason=NULL WHERE event=? AND recipient=?",
          e.id,
          recipient,
        );
      sql.exec(
        "UPDATE notification_cards SET revision=? WHERE bot=? AND order_number=? AND recipient=? AND side=?",
        body.revision,
        bot.id,
        event.order_number,
        recipient,
        kind,
      );
      return;
    }
    for (const e of claimed) {
      if (known && error.retryable && e.attempts < 7) {
        const due =
          now +
          Math.ceil(
            Math.max(error.retryAfterMs, Math.min(3_600_000, 10_000 * 2 ** e.attempts) * (1 + Math.random() / 4)),
          );
        storage.transactionSync(() => {
          sql.exec(
            "UPDATE workday_notice_delivery SET outcome=NULL,attempts=attempts+1,due_at=? WHERE event=? AND recipient=?",
            due,
            e.id,
            recipient,
          );
          ensureLegacyNotification(storage, e.id, recipient, due, e.attempts + 1);
        });
      } else if (known && error.permanent)
        sql.exec(
          "UPDATE workday_notice_delivery SET outcome='failed',reason=? WHERE event=? AND recipient=?",
          edit ? "Сообщение недоступно для правки" : "Бот недоступен",
          e.id,
          recipient,
        );
    }
    if (
      known &&
      error.permanent &&
      (error.failure.httpStatus === 403 || error.telegram.description === "Bad Request: chat not found")
    )
      sql.exec(
        "INSERT INTO notification_channels(bot,customer,available) VALUES(?,?,0) ON CONFLICT(bot,customer) DO UPDATE SET available=0",
        bot.id,
        `telegram:${recipient}`,
      );
    console.warn("Не удалось подтвердить доставку уведомления о заказе", {
      errorClass: error instanceof Error ? error.constructor.name : typeof error,
      ...(known ? { ...error.failure, ...error.telegram } : {}),
    });
  }
}
