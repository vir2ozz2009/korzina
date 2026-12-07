import { defaultShopTimeZone, formatShopDay } from "../../../src/shared/datetime";
import { formatMinor } from "../../../src/shared/money";
import { unpackOrder } from "../checkout/buyer-orders";
import { orderBalance, orderFinance, orderWorkflow } from "../checkout/order-workflow";
import { buyerEvent } from "./buyer-notification-event";
import { type Button, type CardContext, chatSummary, type Notice, rowFor, saveAction } from "./notification-model";

export { buyerEvent } from "./buyer-notification-event";
export { type Button, type CardContext, type Notice, rowFor, saveAction, topicFor } from "./notification-model";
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
  if (!row) return undefined;
  const snapshot = unpackOrder(row),
    work = orderWorkflow(row);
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
  let result = buyer ? buyerEvent(storage, event, row, now, context.zone) : undefined;
  let buttons: Button[] = [];
  if (!buyer) {
    let title = "",
      sound = false;
    if (event.kind === "new" && row.status !== "placed") return undefined;
    if (event.kind === "new") {
      title = "Новый заказ";
      sound = true;
    } else if (event.kind === "receipt") {
      if (row.payment_status !== "pending_review" && work.topUp?.status !== "pending_review") return undefined;
      title = "Новый чек на проверке";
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
    } else if (event.actor)
      title = `${event.kind === "order.accept" ? "Принял" : /cancel/.test(event.kind) ? "Отменил" : /Refund/.test(event.kind) ? "Возврат отметил" : /Payment|Transfer/.test(event.kind) ? "Оплату подтвердил" : "Изменил"}: ${actorName ?? "Сотрудник"}`;
    if (!title) return undefined;
    if (event.kind === "new" || event.kind === "receipt") {
      if ((row.payment_status === "pending_review" || work.topUp?.status === "pending_review") && money)
        buttons = [link("Проверить чек", "receipt"), link("Открыть")];
      else if (event.kind === "new" && row.status === "placed" && permissions.includes("orders"))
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
        event.kind === "new" ? "Чек на проверке" : result.title,
        `${formatMinor(snapshot.totalMinor, snapshot.currency)} · Чек на проверке`,
      ].join("\n"),
      reply_markup: { inline_keyboard: [buttons.length ? buttons.slice(0, 2) : [link("Проверить чек", "receipt")]] },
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
  const summary = [context.name, `Заказ №${row.number}`, result.title];
  if (money)
    summary.push(
      `${formatMinor(snapshot.totalMinor, snapshot.currency)} · ${row.payment_status === "confirmed" ? "Оплата подтверждена" : row.payment_status === "pending_review" ? "Чек на проверке" : "Не оплачен"}`,
    );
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
  if (!buyer && money) {
    const balance = orderBalance(orderFinance(work, snapshot, row.payment_status), snapshot.totalMinor, row.status);
    if (balance.debtMinor) summary.push(`К доплате · ${formatMinor(balance.debtMinor, snapshot.currency)}`);
    if (balance.refundMinor) summary.push(`К возврату · ${formatMinor(balance.refundMinor, snapshot.currency)}`);
  }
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
    summary[2] = event.kind.startsWith("time") ? "Подойдёт другое время?" : "Магазин предлагает замену";
    buttons = [link("Посмотреть", event.kind.startsWith("time") ? "time" : "changes")];
  }
  return {
    text: summary.join("\n"),
    reply_markup: { inline_keyboard: [buttons.slice(0, 2)] },
    sound: result.sound,
    revision: row.version,
  };
}
