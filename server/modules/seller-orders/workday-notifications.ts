import type { AuthSecrets } from "../../auth/config";
import { notificationOrigin, storefrontUrl } from "../../platform/storefront-url";
import { staffBot, staffBotToken } from "../../platform/team/bot";
import { staffRecipients } from "../../platform/team/notifications";
import { shopTimeZoneSql } from "../../shop/time-zone";
import { validRegularEvent } from "../regular-orders/reminders";
import { cleanupNotificationRecords } from "./notification-cleanup";
import { ensureLegacyNotification } from "./notification-compatibility";
import { deliverNotification } from "./notification-delivery";
import {
  type CardContext,
  type Delivery,
  type Notice,
  rowFor,
  notificationSide as side,
  topicFor,
} from "./notification-model";
import {
  finishReminderWaits,
  prepareReminderNotice,
  prepareReminders,
  reminderCurrent,
} from "./notification-reminders";
import { renderNotifications } from "./notification-render";
import { recordReceiptWaits } from "./notification-waits";
import { expandStockNotices } from "./stock-notification";

async function audience(storage: DurableObjectStorage, env: Env, shop: string, bot: string, event: Notice) {
  if (event.recipient) return [event.recipient];
  const recipients = await staffRecipients(env.PLATFORM, shop, bot, undefined, topicFor(event));
  if (event.kind !== "new") return recipients;
  const order = rowFor(storage, event.order_number ?? 0);
  return order?.payment_status === "pending_review"
    ? [
        ...new Set([
          ...recipients,
          ...(await staffRecipients(env.PLATFORM, shop, bot, undefined, "paymentsAndReceipts")),
        ]),
      ]
    : recipients;
}
async function allowed(
  storage: DurableObjectStorage,
  env: Env,
  shop: string,
  bot: string,
  event: Delivery,
  now: number,
) {
  if (!reminderCurrent(storage, event, now)) return false;
  if (event.recipient) {
    if (event.kind === "promo") return true; // The promo sender rechecks consent, channel and offer below.
    if (event.kind === "regular")
      return validRegularEvent(storage, {
        recipient: event.chat,
        order_number: event.order_number ?? 0,
        event_key: event.id,
      });
    const row = rowFor(storage, event.order_number ?? 0);
    const linked = row && JSON.parse(row.snapshot).telegramLinked;
    return !!row && row.customer === `telegram:${event.chat}` && (linked === true || linked === 1);
  }
  if ((await staffRecipients(env.PLATFORM, shop, bot, event.chat, topicFor(event))).length) return true;
  return (
    event.kind === "new" &&
    rowFor(storage, event.order_number ?? 0)?.payment_status === "pending_review" &&
    !!(await staffRecipients(env.PLATFORM, shop, bot, event.chat, "paymentsAndReceipts")).length
  );
}
export async function sendWorkdayNotifications(
  storage: DurableObjectStorage,
  env: Env & AuthSecrets,
  shop: string,
  now: number,
) {
  const sql = storage.sql;
  const moreReceipts = recordReceiptWaits(storage);
  if (moreReceipts) await storage.setAlarm(now + 1000);
  await prepareReminders(storage, now);
  for (const event of sql
    .exec<Notice>(
      `SELECT * FROM workday_notice e WHERE kind LIKE 'reminder.%' AND due_at<=? AND expires_at>? AND
    (expanded=0 OR EXISTS(SELECT 1 FROM workday_notice_delivery d WHERE d.event=e.id AND (d.outcome IS NULL OR d.outcome='queued'))) ORDER BY due_at LIMIT 100`,
      now,
      now,
    )
    .toArray())
    prepareReminderNotice(storage, event, now);
  const moreStock = expandStockNotices(storage);
  if (moreStock) await storage.setAlarm(now + 1000);
  // Terminal identities survive expiry: a restored/late producer cannot revive a send with unknown outcome.
  sql.exec(
    "UPDATE workday_notice_delivery SET outcome='failed',reason='Срок отправки истёк' WHERE (outcome IS NULL OR outcome='queued') AND event IN (SELECT id FROM workday_notice WHERE expires_at<=?)",
    now,
  );
  sql.exec("UPDATE workday_notice SET expanded=1 WHERE expanded=0 AND expires_at<=?", now);
  sql.exec(
    "DELETE FROM notification_actions WHERE token IN (SELECT token FROM notification_actions WHERE expires_at<=? LIMIT 100)",
    now,
  );
  cleanupNotificationRecords(storage, now);
  finishReminderWaits(storage);
  const pending = sql
    .exec<Notice>(
      "SELECT * FROM workday_notice WHERE expanded=0 AND kind<>'broadcast' AND expires_at>? AND due_at<=? ORDER BY rowid LIMIT 40",
      now,
      now,
    )
    .toArray();
  const hasDue = sql
    .exec(
      "SELECT 1 FROM workday_notice_delivery WHERE event NOT IN (SELECT id FROM workday_notice WHERE kind='broadcast') AND (outcome IS NULL OR outcome='queued') AND due_at<=? LIMIT 1",
      now,
    )
    .toArray().length;
  if (!pending.length && !hasDue) {
    await scheduleNotifications(storage, now);
    return false;
  }
  const bot = await staffBot(env.PLATFORM, shop),
    token = await staffBotToken(bot, shop, env);
  if (!bot || !token) {
    // A missing channel can become available for at most one day; the expiry alarm bounds it without polling.
    await scheduleNotifications(storage, now, true);
    return false;
  }
  for (const event of pending) {
    const recipients = await audience(storage, env, shop, bot.id, event);
    storage.transactionSync(() => {
      if (!sql.exec("UPDATE workday_notice SET expanded=1 WHERE id=? AND expanded=0", event.id).rowsWritten) return;
      for (const recipient of recipients) {
        sql.exec(
          "INSERT OR IGNORE INTO workday_notice_delivery(event,recipient,due_at,bot) VALUES(?,?,?,?)",
          event.id,
          recipient,
          Math.max(now, event.due_at),
          bot.id,
        );
        ensureLegacyNotification(storage, event.id, recipient, Math.max(now, event.due_at));
      }
    });
  }
  const queue = sql
    .exec<Delivery>(
      `SELECT e.*,d.recipient AS chat,d.attempts,d.bot FROM workday_notice_delivery d JOIN workday_notice e ON e.id=d.event WHERE e.legacy_event IS NULL AND e.kind<>'broadcast' AND (d.outcome IS NULL OR d.outcome='queued') AND d.due_at<=? AND e.expires_at>? ORDER BY d.due_at,e.rowid LIMIT 100`,
      now,
      now,
    )
    .toArray();
  const metadata = await env.PLATFORM.withSession("first-primary")
    .prepare("SELECT slug,name,status FROM shops WHERE id=?")
    .bind(shop)
    .first<{ slug: string; name: string; status: string }>();
  if (!metadata) return;
  const origin = notificationOrigin(env.APP_ENV),
    buyerUrl = new URL(storefrontUrl(origin, env.APP_ENV, metadata.slug));
  const sellerUrl = new URL(`/api/platform/storefront/${encodeURIComponent(shop)}`, origin);
  sellerUrl.searchParams.set("destination", "seller");
  const context: CardContext = {
    shop,
    name: metadata.name,
    buyerUrl,
    sellerUrl,
    reviews: !!sql.exec<{ enabled: number }>("SELECT enabled FROM review_state WHERE id=1").toArray()[0]?.enabled,
    zone: sql.exec<{ zone: string }>(`SELECT ${shopTimeZoneSql} AS zone`).one().zone,
  };
  const groups = new Map<string, Delivery[]>();
  for (const event of queue) {
    const key = JSON.stringify([event.chat, side(event), event.order_number ?? event.id]);
    const entries = groups.get(key) ?? [];
    entries.push(event);
    groups.set(key, entries);
  }
  for (const entries of groups.values()) {
    const accepted: Delivery[] = [];
    for (const event of entries) {
      const permit = (!event.bot || event.bot === bot.id) && (await allowed(storage, env, shop, bot.id, event, now));
      const own =
        side(event) === "seller" &&
        event.actor &&
        (await env.PLATFORM.withSession("first-primary")
          .prepare("SELECT 1 FROM accounts WHERE id=? AND telegram_id=?")
          .bind(event.actor, event.chat)
          .first());
      if (!permit || own)
        sql.exec(
          "UPDATE workday_notice_delivery SET outcome='revoked',reason=? WHERE event=? AND recipient=? AND (outcome IS NULL OR outcome='queued')",
          own ? "Собственное действие" : "Доступ изменился",
          event.id,
          event.chat,
        );
      else accepted.push(event);
    }
    if (!accepted.length) continue;
    const { event, body, permissions } = await renderNotifications(
      storage,
      env,
      shop,
      bot,
      accepted,
      context,
      metadata.status,
      now,
    );
    const recipient = event.chat;
    if (!body) {
      for (const e of accepted)
        sql.exec(
          "UPDATE workday_notice_delivery SET outcome='failed',reason=COALESCE(reason,'Событие больше не актуально') WHERE event=? AND recipient=? AND (outcome IS NULL OR outcome='queued')",
          e.id,
          recipient,
        );
      continue;
    }
    await deliverNotification(storage, env, shop, bot, token, accepted, event, body, now, permissions);
  }
  finishReminderWaits(storage);
  await scheduleNotifications(storage, now);
  return queue.length > 0;
}
async function scheduleNotifications(storage: DurableObjectStorage, now: number, missingChannel = false) {
  const sql = storage.sql;
  const next = sql
    .exec<{ due: number | null }>(
      `SELECT MIN(due) AS due FROM (
 SELECT ${missingChannel ? "e.expires_at" : "MAX(d.due_at,?)"} AS due FROM workday_notice_delivery d JOIN workday_notice e ON e.id=d.event WHERE e.legacy_event IS NULL AND e.kind<>'broadcast' AND (d.outcome IS NULL OR d.outcome='queued')
 UNION ALL SELECT ${missingChannel ? "expires_at" : "MAX(due_at,?)"} FROM workday_notice WHERE expanded=0
 UNION ALL SELECT expires_at FROM notification_actions
 UNION ALL SELECT MIN(expires_at) FROM workday_notice WHERE expanded=1 AND expires_at<9223372036854775807)`,
      ...(missingChannel ? [] : [now + 1000, now + 1000]),
    )
    .one().due;
  if (next !== null && next < Number.MAX_SAFE_INTEGER) {
    const current = await storage.getAlarm();
    if (current === null || current > Math.max(now + 1000, next)) await storage.setAlarm(Math.max(now + 1000, next));
  }
}
