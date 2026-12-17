import type { AuthSecrets } from "../../auth/config";
import { shopTimeZoneSql } from "../../shop/time-zone";
import { dispatchBroadcasts, scheduleBroadcasts } from "../broadcasts/dispatch";
import { scheduleProductMessages, sendProductMessages } from "../made-to-order/notifications";
import { scheduleRegular } from "../regular-orders/reminders";
import { sendBuyerChatNotifications } from "./buyer-chat-notification";
import { signalSellerNotificationResults } from "./live";
import { type Notice, orderCard } from "./notification-card";
import { recordOrderWaits } from "./notification-waits";
import { sendWorkdayNotifications } from "./workday-notifications";

export async function expandNewOrders(
  storage: DurableObjectStorage,
  _env: Env & AuthSecrets,
  _shop: string,
  now: number,
) {
  const orders = storage.sql
    .exec<{ number: number; created: number; customer: string; linked: number; version: number }>(
      `SELECT p.order_number AS number,p.created_at AS created,o.customer,json_extract(o.snapshot,'$.telegramLinked') AS linked,o.version FROM order_outbox p JOIN orders o ON o.number=p.order_number WHERE p.order_number>CAST((SELECT value FROM settings WHERE key='seller_notification_watermark') AS INTEGER) ORDER BY p.order_number LIMIT 20`,
    )
    .toArray();
  storage.transactionSync(() => {
    for (const order of orders) {
      recordOrderWaits(storage, order.number, order.created);
      if (order.created + 86_400_000 <= now) continue;
      storage.sql.exec(
        "INSERT OR IGNORE INTO workday_notice(id,kind,order_number,created_at,expires_at,revision) VALUES(?,'new',?,?,?,?)",
        `new:${order.number}:seller`,
        order.number,
        order.created,
        order.created + 86_400_000,
        order.version,
      );
      if (order.linked && /^telegram:\d+$/.test(order.customer))
        storage.sql.exec(
          "INSERT OR IGNORE INTO workday_notice(id,kind,order_number,recipient,created_at,expires_at,revision) VALUES(?,'new',?,?,?,?,?)",
          `new:${order.number}:buyer`,
          order.number,
          order.customer.slice(9),
          order.created,
          order.created + 86_400_000,
          order.version,
        );
    }
    if (orders.length)
      storage.sql.exec(
        "UPDATE settings SET value=? WHERE key='seller_notification_watermark'",
        orders.at(-1)?.number ?? 0,
      );
  });
  return orders.length === 20;
}
export async function sendOrderNotifications(
  storage: DurableObjectStorage,
  env: Env & AuthSecrets,
  now = Date.now(),
  ctx?: DurableObjectState,
) {
  const shop = storage.sql
    .exec<{ value: string }>("SELECT value FROM settings WHERE key='shop_id'")
    .toArray()[0]?.value;
  if (!shop) return;
  if (ctx) sendBuyerChatNotifications(storage, ctx, now);
  const more = await expandNewOrders(storage, env, shop, now);
  const dispatched = await sendWorkdayNotifications(storage, env, shop, now);
  if (dispatched && ctx) await signalSellerNotificationResults(ctx, env.PLATFORM);
  if (!dispatched) await dispatchBroadcasts(storage, env, shop, now);
  else await scheduleBroadcasts(storage, now);
  await sendProductMessages(storage, env, shop, now);
  await scheduleProductMessages(storage, now);
  await scheduleRegular(storage, now);
  if (more) {
    const current = await storage.getAlarm();
    if (current === null || current > now + 1000) await storage.setAlarm(now + 1000);
  }
}

// Shared projection used by the release smoke harness without contacting Telegram.
export function telegramMessage(
  storage: DurableObjectStorage,
  origin: string,
  shop: string,
  event: {
    kind: string;
    order_number: number;
    recipient: string;
    amount: number;
    currency: string;
    event_key?: string;
  },
  now: number,
  buyerStorefront?: string,
) {
  const sellerUrl = new URL(`/api/platform/storefront/${encodeURIComponent(shop)}`, origin);
  sellerUrl.searchParams.set("destination", "seller");
  const notice: Notice = {
    id: event.event_key ?? "projection",
    kind: event.kind,
    order_number: event.order_number,
    recipient: event.kind === "new" ? null : event.recipient,
    amount: event.amount,
    currency: event.currency,
    source_event: null,
    actor: null,
    revision: 0,
    created_at: now,
    due_at: now,
    expires_at: now + 86_400_000,
    product: null,
    variant: null,
    remaining: null,
    product_id: null,
    variant_id: null,
  };
  const card = orderCard(
    storage,
    {
      shop,
      name: "Магазин",
      sellerUrl,
      buyerUrl: new URL(buyerStorefront ?? origin),
      reviews: false,
      zone: storage.sql.exec<{ zone: string }>(`SELECT ${shopTimeZoneSql} AS zone`).one().zone,
    },
    notice,
    event.recipient,
    "projection",
    ["orders", "payments"],
    now,
  );
  return { chat_id: event.recipient, text: card?.text ?? "", reply_markup: card?.reply_markup };
}
