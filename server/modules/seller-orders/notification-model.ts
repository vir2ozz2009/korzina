import type { NotificationTopic } from "../../../src/shared/contracts/staff";
import type { OrderRow } from "../checkout/buyer-orders";
export type Notice = {
  id: string;
  kind: string;
  order_number: number | null;
  recipient: string | null;
  product: string | null;
  variant: string | null;
  remaining: number | null;
  product_id: string | null;
  variant_id: string | null;
  source_event: number | null;
  actor: string | null;
  revision: number;
  created_at: number;
  due_at: number;
  expires_at: number;
  demand?: string | null;
  amount: number;
  currency: string;
};
export type CardContext = {
  shop: string;
  name: string;
  sellerUrl: URL;
  buyerUrl: URL;
  zone?: string;
  reviews: boolean;
};
export type Button = { text: string; web_app?: { url: string }; url?: string; callback_data?: string };
export function topicFor(event: Notice): NotificationTopic {
  if (event.kind === "stock") return "lowStock";
  if (event.kind === "chat") return "messages";
  if (
    event.kind === "receipt" ||
    event.kind === "reminder.receipt" ||
    /Payment|Proof|Transfer|Refund|DeliveryFee|waiveDue/.test(event.kind)
  )
    return "paymentsAndReceipts";
  if (/cancel/.test(event.kind)) return "cancellations";
  return "newOrders";
}
export function rowFor(storage: DurableObjectStorage, number: number) {
  return storage.sql.exec<OrderRow>("SELECT * FROM orders WHERE number=?", number).toArray()[0];
}
export function saveAction(
  storage: DurableObjectStorage,
  bot: string,
  recipient: string,
  side: string,
  operation: string,
  object: string,
  revision: number,
  payload: object,
  now: number,
) {
  const token = crypto.randomUUID();
  storage.sql.exec(
    "INSERT INTO notification_actions(token,bot,recipient,side,operation,object_id,revision,payload,expires_at) VALUES(?,?,?,?,?,?,?,?,?)",
    token,
    bot,
    recipient,
    side,
    operation,
    object,
    revision,
    JSON.stringify(payload),
    now + 86_400_000,
  );
  return `notify:${token}`;
}
export function chatSummary(storage: DurableObjectStorage, event: Notice) {
  const side = event.recipient ? "buyer" : "seller";
  const rows = storage.sql
    .exec<{ details: string }>(
      `SELECT details FROM buyer_order_events WHERE order_number=? AND event=? AND created_at>=? AND created_at<? AND id>COALESCE((SELECT ${side}_seen FROM order_chat WHERE order_number=?),0) ORDER BY id`,
      event.order_number,
      `chat.${side === "buyer" ? "seller" : "buyer"}`,
      event.created_at,
      event.due_at,
      event.order_number,
    )
    .toArray();
  if (!rows.length) return undefined;
  const text = (JSON.parse(rows.at(-1)?.details ?? "{}") as { text?: string }).text || "Фото";
  return `${rows.length} ${rows.length % 10 === 1 && rows.length % 100 !== 11 ? "новое сообщение" : rows.length % 10 >= 2 && rows.length % 10 <= 4 && (rows.length % 100 < 12 || rows.length % 100 > 14) ? "новых сообщения" : "новых сообщений"}\n${Array.from(text).slice(0, 200).join("")}${Array.from(text).length > 200 ? "…" : ""}`;
}

export type Delivery = Notice & { chat: string; attempts: number; bot: string | null; editOnly?: number };
export type NotificationBody = {
  text: string;
  reply_markup?: { inline_keyboard: Button[][] };
  sound: boolean;
  newCard?: boolean;
  revision: number;
};
export function notificationSide(event: Notice) {
  return event.kind === "promo" ? "promo" : event.kind === "regular" ? "regular" : event.recipient ? "buyer" : "seller";
}
