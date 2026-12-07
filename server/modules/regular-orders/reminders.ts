import { shopDateTime } from "../../../src/shared/datetime";
import { formatMinor } from "../../../src/shared/money";
import type { AuthSecrets } from "../../auth/config";
import { managedBot } from "../../platform/admin/shop-bot";
import { readFeatures } from "../../platform/features";
import { shopTimeZoneSql } from "../../shop/time-zone";
import { regularProgram } from "./program";
import { countdown, issueRegular, type Subscription, subscription, subscriptionColumns } from "./service";

export async function scheduleRegular(storage: DurableObjectStorage, now = Date.now()) {
  if (!regularProgram(storage).active) return;
  const due = storage.sql
    .exec<{ due: number | null }>(
      "SELECT MIN(due_at) AS due FROM (SELECT due_at FROM regular_subscriptions WHERE enabled=1 AND due_at IS NOT NULL UNION ALL SELECT d.due_at FROM workday_notice_delivery d JOIN workday_notice e ON e.id=d.event WHERE e.kind='regular' AND (d.outcome IS NULL OR d.outcome='queued'))",
    )
    .one().due;
  if (due === null) return;
  const next = Math.max(now + 1000, due),
    current = await storage.getAlarm();
  if (current === null || current > next) await storage.setAlarm(next);
}
export function processRegularDue(
  storage: DurableObjectStorage,
  zone: string,
  telegram: boolean,
  promotions: boolean,
  now = Date.now(),
  customer?: string,
) {
  if (!regularProgram(storage).active) return 0;
  const rows = storage.sql
    .exec<Subscription>(
      `SELECT ${subscriptionColumns} FROM regular_subscriptions WHERE enabled=1 AND due_at<=? ${customer ? "AND customer=?" : ""} ORDER BY due_at LIMIT 20`,
      now,
      ...(customer ? [customer] : []),
    )
    .toArray();
  storage.transactionSync(() => {
    for (const row of rows) {
      const due = countdown(row.last_created, row.period, zone);
      if (due.at > now) {
        storage.sql.exec("UPDATE regular_subscriptions SET due_at=? WHERE customer=?", due.at, row.customer);
        continue;
      }
      const today = shopDateTime(now, zone).date;
      const send = telegram && !row.processed && today === due.date;
      const offer =
        send && !row.issued
          ? issueRegular(storage, row.customer, row.period, row.last_created, zone, promotions, now)
          : null;
      storage.sql.exec(
        "UPDATE regular_subscriptions SET due_at=NULL,processed=1,issued=MAX(issued,?),offer_id=COALESCE(?,offer_id) WHERE customer=?",
        offer ? 1 : 0,
        offer,
        row.customer,
      );
      if (send)
        storage.sql.exec(
          `INSERT OR IGNORE INTO order_notification_outbox(event_key,kind,order_number,recipient,amount,currency,due_at,runtime)
        SELECT ?,'regular',number,?,total_minor,currency,?,17 FROM seller_order_index WHERE number=?`,
          `regular:${row.last_order}:${row.version}`,
          row.customer.slice(9),
          now,
          row.last_order,
        );
    }
  });
  return rows.length;
}
export async function runRegularReminders(storage: DurableObjectStorage, env: Env & AuthSecrets, now = Date.now()) {
  const pending = storage.sql
    .exec("SELECT 1 FROM regular_subscriptions WHERE enabled=1 AND due_at<=? LIMIT 1", now)
    .toArray().length;
  if (!pending || !regularProgram(storage).active) return;
  const { shop, zone } = storage.sql
    .exec<{ shop: string; zone: string }>(
      `SELECT (SELECT value FROM settings WHERE key='shop_id') AS shop,${shopTimeZoneSql} AS zone`,
    )
    .one();
  if (!shop) return;
  const bot = await managedBot(env.PLATFORM, shop),
    features = await readFeatures(env.PLATFORM, shop);
  const active = await env.PLATFORM.withSession("first-primary")
    .prepare("SELECT status FROM shops WHERE id=?")
    .bind(shop)
    .first<string>("status");
  processRegularDue(storage, zone, !!(bot?.token && bot.telegramId && active === "active"), features.promotions, now);
}
export function validRegularEvent(
  storage: DurableObjectStorage,
  event: { recipient: string; order_number: number; event_key: string },
) {
  const row = subscription(storage, `telegram:${event.recipient}`);
  return (
    !!row?.enabled &&
    !!row.processed &&
    row.last_order === event.order_number &&
    event.event_key === `regular:${row.last_order}:${row.version}` &&
    regularProgram(storage).active
  );
}
export function regularMessage(
  storage: DurableObjectStorage,
  event: { recipient: string; order_number: number },
  zone: string,
  url: URL,
  now = Date.now(),
) {
  const row = subscription(storage, `telegram:${event.recipient}`);
  if (!row) throw new Error("Missing regular preference");
  const order = storage.sql
    .exec<{ snapshot: string; created_at: number }>(
      "SELECT COALESCE(placed_snapshot,snapshot) AS snapshot,created_at FROM orders WHERE number=? AND customer=?",
      event.order_number,
      row.customer,
    )
    .one();
  const snapshot = JSON.parse(order.snapshot) as {
    lines: { name: string; unit: string; quantity: number }[];
    totalMinor: number;
    currency: string;
  };
  const date = new Intl.DateTimeFormat("ru-RU", { timeZone: zone, day: "numeric", month: "long" }).format(
    order.created_at,
  );
  const names = snapshot.lines.map((line) => line.name.toLocaleLowerCase("ru"));
  const summary = names.slice(0, 3).join(", ") + (names.length > 3 ? ` и ещё ${names.length - 3}` : "");
  const offer = row.offer_id
    ? storage.sql
        .exec<{ rate: number; through: string }>(
          `SELECT json_extract(terms,'$.discount.value') AS rate,json_extract(terms,'$.throughDate') AS through FROM promo_offers WHERE id=? AND state='published' AND ends_at>?`,
          row.offer_id,
          now,
        )
        .toArray()[0]
    : undefined;
  const through = offer
    ? new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", day: "numeric", month: "long" }).format(
        new Date(`${offer.through}T00:00:00Z`),
      )
    : null;
  url.pathname = `/orders/${event.order_number}`;
  url.searchParams.set("repeat", "1");
  return {
    chat_id: event.recipient,
    text: [
      `Вы заказывали ${date}: ${summary} — ${formatMinor(snapshot.totalMinor, snapshot.currency)}`,
      ...(offer ? [`Скидка ${offer.rate / 100}% до ${through}`] : []),
    ].join("\n\n"),
    reply_markup: {
      inline_keyboard: [
        [{ text: "Повторить заказ", web_app: { url: url.href } }],
        [{ text: "Больше не напоминать", callback_data: `regular_off:${row.token}` }],
      ],
    },
  };
}
export function rebaseRegularDates(storage: DurableObjectStorage, zone: string, now = Date.now()) {
  let after = "";
  for (;;) {
    const rows = storage.sql
      .exec<Pick<Subscription, "customer" | "last_created" | "period">>(
        "SELECT customer,last_created,period FROM regular_subscriptions WHERE customer>? AND enabled=1 AND processed=0 AND due_at IS NOT NULL ORDER BY customer LIMIT 50",
        after,
      )
      .toArray();
    if (!rows.length) break;
    for (const row of rows) {
      const due = countdown(row.last_created, row.period, zone);
      storage.sql.exec(
        "UPDATE regular_subscriptions SET due_at=? WHERE customer=?",
        due.date < shopDateTime(now, zone).date ? null : due.at,
        row.customer,
      );
    }
    after = rows[rows.length - 1].customer;
  }
}
