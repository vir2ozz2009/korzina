import { defaultShopTimeZone, formatShopDay } from "../../../src/shared/datetime";
import { unpackOrder } from "../checkout/buyer-orders";
import { orderWorkflow } from "../checkout/order-workflow";
import { buyerEvent } from "./buyer-notification-event";
import { type Button, type CardContext, chatSummary, type Notice, rowFor, saveAction } from "./notification-model";
import { reminderCurrent } from "./notification-reminders";
import { morningCard, paymentSummary } from "./notification-summary";
import { colleagueEvent, telegramEvent } from "./notification-text";

export { buyerEvent } from "./buyer-notification-event";
export { type Button, type CardContext, type Notice, rowFor, saveAction } from "./notification-model";
export function orderCard(
  storage: DurableObjectStorage,
  context: CardContext,
  event: Notice,
  recipient: string,
  bot: string,
  permissions: string[],
  now: number,
  actorName?: string,
) {
  const row = rowFor(storage, event.order_number ?? 0);
  if (!row || !reminderCurrent(storage, event, now)) return undefined;
  const snapshot = unpackOrder(row),
    work = orderWorkflow(row);
  if (!event.recipient && !permissions.includes("orders") && !permissions.includes("payments")) return undefined;
  const buyer = !!event.recipient,
    money = buyer || permissions.includes("payments");
  const url = new URL(buyer ? context.buyerUrl : context.sellerUrl);
  if (buyer) url.pathname = `/orders/${row.number}`;
  else url.searchParams.set("order", String(row.number));
  const link = (text: string, step = ""): Button => {
    const target = new URL(url);
    if (buyer) {
      if (step === "chat" || step === "changes") target.pathname += `/${step}`;
      else if (step) target.searchParams.set(step, "1");
    } else if (step === "chat") {
      target.searchParams.delete("order");
      target.searchParams.set("chat", String(row.number));
    } else if (step === "receipt") target.searchParams.set("receipt", "1");
    return { text, web_app: { url: target.href } };
  };
  if (event.kind === "reminder.morning") return morningCard(row, context, link("Открыть заказ"));
  let result = buyer ? buyerEvent(storage, event, row, now, context.zone) : undefined;
  let buttons: Button[] = [];
  if (!buyer) {
    let title = "",
      sound = false;
    if ((event.kind === "new" || event.kind === "reminder.accept") && row.status !== "placed") return undefined;
    if (event.kind === "new" || event.kind === "reminder.accept") {
      title = event.kind === "new" ? "Новый заказ" : `Заказ №${row.number} ждёт принятия`;
      sound = true;
    } else if (event.kind === "receipt" || event.kind === "reminder.receipt") {
      if (row.payment_status !== "pending_review" && work.topUp?.status !== "pending_review") return undefined;
      title = event.kind === "receipt" ? "Новый чек на проверке" : `Чек по заказу №${row.number} ждёт проверки`;
      sound = true;
    } else if (event.kind === "chat") {
      title = chatSummary(storage, event) ?? "";
      sound = !!title;
    } else if (event.actor === row.customer) {
      title = /cancel/.test(event.kind)
        ? "Покупатель отменил заказ"
        : event.kind === "composition.answered"
          ? "Покупатель ответил на замену"
          : event.kind.startsWith("time.")
            ? "Покупатель ответил о времени"
            : "Покупатель изменил заказ";
      sound = true;
      if (event.kind === "composition.answered") {
        const saved = storage.sql
          .exec<{ details: string }>("SELECT details FROM buyer_order_events WHERE id=?", event.source_event)
          .toArray()[0];
        title =
          JSON.parse(saved?.details ?? "{}").lines?.[0]?.status === "accepted"
            ? "Покупатель согласился на замену"
            : "Покупателю не нужна замена";
      }
      if (event.kind.startsWith("time."))
        title = work.timeChange?.status === "pending" ? "Покупатель просит другое время" : "Покупателю подходит время";
    } else if (event.actor) title = colleagueEvent(event.kind, actorName);
    if (!title) return undefined;
    if (event.kind === "new" || event.kind === "receipt" || event.kind.startsWith("reminder.")) {
      if ((row.payment_status === "pending_review" || work.topUp?.status === "pending_review") && money)
        buttons = [link("Проверить чек", "receipt"), link("Открыть")];
      else if (
        (event.kind === "new" || event.kind === "reminder.accept") &&
        row.status === "placed" &&
        permissions.includes("orders")
      )
        buttons = [
          {
            text: "Принять",
            callback_data: saveAction(
              storage,
              bot,
              recipient,
              "seller",
              "accept",
              String(row.number),
              row.version,
              {},
              now,
            ),
          },
          link("Открыть"),
        ];
    }
    result = { title, sound, step: event.kind === "chat" ? "chat" : "", direct: undefined };
  }
  if (!result) return undefined;
  if (!buyer && !permissions.includes("orders"))
    return {
      text: [
        context.name,
        `Заказ №${row.number}`,
        telegramEvent(event.kind === "new" ? "Новый чек на проверке" : result.title),
        ...paymentSummary(row, true),
      ].join("\n"),
      reply_markup: { inline_keyboard: [buttons.length ? buttons.slice(0, 2) : [link("Открыть")]] },
      sound: result.sound,
      revision: row.version,
    };
  if (buyer) {
    if (result.direct)
      buttons.push({
        text: result.direct.text,
        callback_data: saveAction(
          storage,
          bot,
          recipient,
          "buyer",
          result.direct.operation,
          String(row.number),
          row.version,
          result.direct.payload,
          now,
        ),
      });
    if (row.status === "completed") {
      buttons = [link("Повторить заказ", "repeat")];
      if (context.reviews) buttons.push(link("Оценить товары", "review"));
    } else if (
      result.title.startsWith("Заказ готов") &&
      snapshot.fulfillment.mode === "pickup" &&
      snapshot.fulfillment.pickup.address
    ) {
      buttons = [
        {
          text: "Маршрут",
          url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(snapshot.fulfillment.pickup.address)}`,
        },
        link("Открыть заказ"),
      ];
    } else
      buttons.push(
        link(
          (
            {
              proof: "Отправить чек",
              pay: "Доплатить",
              repeat: "Повторить заказ",
              changes: "Посмотреть",
              time: "Другое время",
              chat: "Ответить",
            } as Record<string, string>
          )[result.step] ?? "Открыть заказ",
          result.step,
        ),
      );
  } else if (!buttons.length) buttons = [link(result.step === "chat" ? "Ответить" : "Открыть", result.step)];
  const summary = [context.name, `Заказ №${row.number}`, telegramEvent(result.title)];
  if (money) summary.push(...paymentSummary(row, false));
  const zone = context.zone ?? defaultShopTimeZone;
  summary.push(
    [
      snapshot.time && formatShopDay(snapshot.time.date, zone, now),
      snapshot.time?.slotId?.replace("-", "–") || "Время согласуем",
      snapshot.receiving.mode === "pickup" ? "Самовывоз" : "Доставка",
    ]
      .filter(Boolean)
      .join(" · "),
  );
  if (!buyer && money) summary.push(...paymentSummary(row, true).slice(1));
  const place =
    snapshot.receiving.mode === "pickup" && snapshot.fulfillment.mode === "pickup"
      ? snapshot.fulfillment.pickup.address
      : snapshot.receiving.mode === "delivery"
        ? snapshot.receiving.address
        : "";
  if (place) summary.push(place);
  if (!buyer && event.kind === "new") {
    summary.push(...snapshot.lines.slice(0, 5).map((l) => `${l.name} · ${l.unit} × ${l.quantity}`));
    if (snapshot.lines.length > 5) summary.push(`Ещё ${snapshot.lines.length - 5} поз.`);
  }
  if (summary.join("\n").length > 3500 && (event.kind.startsWith("composition") || event.kind.startsWith("time"))) {
    summary[2] = telegramEvent(event.kind.startsWith("time") ? "Подойдёт другое время?" : "Магазин предлагает замену");
    buttons = [link("Посмотреть", event.kind.startsWith("time") ? "time" : "changes")];
  }
  return {
    text: summary.join("\n"),
    reply_markup: { inline_keyboard: [buttons.slice(0, 2)] },
    sound: result.sound,
    revision: row.version,
  };
}
