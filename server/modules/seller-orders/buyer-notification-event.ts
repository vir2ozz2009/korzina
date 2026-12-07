import { defaultShopTimeZone, formatReceivingTime, formatShopTimestamp } from "../../../src/shared/datetime";
import { formatMinor, minorInput } from "../../../src/shared/money";
import type { OrderRow } from "../checkout/buyer-orders";
import { unpackOrder } from "../checkout/buyer-orders";
import { orderBalance, orderFinance, orderWorkflow } from "../checkout/order-workflow";
import { chatSummary, type Notice } from "./notification-model";
export function buyerEvent(
  storage: DurableObjectStorage,
  event: Notice,
  row: OrderRow,
  now: number,
  zone = defaultShopTimeZone,
) {
  const snapshot = unpackOrder(row),
    work = orderWorkflow(row),
    finance = orderFinance(work, snapshot, row.payment_status),
    balance = orderBalance(finance, snapshot.totalMinor, row.status);
  const money = (n: number) => formatMinor(n, snapshot.currency);
  const details = event.source_event
    ? storage.sql
        .exec<{ details: string | null; reason: string | null }>(
          "SELECT details,reason FROM buyer_order_events WHERE id=?",
          event.source_event,
        )
        .toArray()[0]
    : undefined;
  const saved = JSON.parse(details?.details ?? "{}");
  const kind = event.kind;
  let title = "",
    sound = false,
    step = "",
    direct: { operation: string; payload: object; text: string } | undefined;
  if (kind === "watch" || kind === "order.rollback") {
    title = (
      {
        placed: "Заказ оформлен",
        accepted: "Заказ принят",
        ready: "Заказ готов к выдаче",
        handed: "Курьер в пути",
        completed: "Заказ получен",
        cancelled: "Заказ отменён",
      } as const
    )[row.status];
  } else if (kind === "new" && row.status !== "placed") {
    return undefined;
  } else if (kind === "new") {
    title = "Заказ оформлен";
    sound = true;
  } else if (kind === "chat") {
    title = chatSummary(storage, event) ?? "";
    sound = !!title;
    step = "chat";
  } else if (kind === "order.markRefundReturned") {
    const amount = storage.sql
      .exec<{ amount: number }>(
        "SELECT amount_minor AS amount FROM seller_money_operations WHERE id=? AND kind='returned'",
        event.source_event,
      )
      .toArray()[0]?.amount;
    if (amount) {
      title = `Вернули ${money(amount)}`;
      sound = true;
    }
  } else if (row.status === "cancelled" && !/cancel/.test(kind)) {
    return undefined;
  } else if (row.status === "cancelled") {
    title = event.actor === row.customer || kind === "order.cancelled" ? "Вы отменили заказ" : "Магазин отменил заказ";
    sound = event.actor !== row.customer && kind !== "order.cancelled";
    step = sound ? "repeat" : "";
  } else if (kind === "accepted" || kind === "order.accept") {
    if (row.status === "accepted") {
      title = "Заказ принят";
      sound = event.created_at - row.created_at > 300_000;
    }
  } else if (kind === "ready" || kind === "order.markReady") {
    if (row.status === "ready" && snapshot.receiving.mode === "pickup") {
      title = "Заказ готов к выдаче";
      sound = true;
    }
  } else if (kind === "handed" || kind === "order.handOver") {
    if (row.status === "handed") {
      title = "Курьер в пути";
      sound = true;
    }
  } else if (kind === "completed" || kind === "order.complete" || kind === "order.markPickedUp") {
    if (row.status === "completed") {
      title = "Заказ получен";
      const earned = storage.sql
        .exec<{ amount: number }>(
          "SELECT SUM(amount_minor) AS amount FROM cashback_events WHERE order_number=? AND kind='credited'",
          row.number,
        )
        .one().amount;
      if (earned > 0) title += `\nНачислено ${minorInput(earned, snapshot.currency)} баллов`;
    }
  } else if (kind === "composition" || kind.startsWith("composition.")) {
    const proposal = work.composition,
      pending = proposal?.lines.filter((l) => l.status === "pending") ?? [];
    if (proposal?.expiresAt && proposal.expiresAt > now && pending.length) {
      title = "Магазин предлагает замену";
      sound = true;
      step = "changes";
      const parts = pending.map((l) =>
        [
          l.before &&
            `Было: ${l.before.name} · ${l.before.unit} × ${l.before.quantity} · ${money(l.before.totalMinor)}`,
          l.after &&
            `Предлагаем: ${l.after.name} · ${l.after.unit} × ${l.after.quantity} · ${money(l.after.totalMinor)}`,
          `Разница: ${l.deltaMinor < 0 ? "−" : l.deltaMinor > 0 ? "+" : ""}${money(Math.abs(l.deltaMinor))}`,
        ]
          .filter(Boolean)
          .join("\n"),
      );
      title += `\n${parts.join("\n")}\nОтветить до ${formatShopTimestamp(proposal.expiresAt, zone)}`;
      if (pending.length === 1 && pending[0].after && title.length < 2500)
        direct = {
          operation: "composition",
          text: "Согласен",
          payload: { changeId: proposal.id, lineId: pending[0].id, confirmedLineMinor: pending[0].after.totalMinor },
        };
    } else
      title =
        kind === "composition.answered"
          ? saved.lines?.[0]?.status === "accepted"
            ? "Замена согласована"
            : "Замена не нужна"
          : "В заказе изменения";
  } else if (kind === "time" || kind.startsWith("time.")) {
    const change = work.timeChange;
    if (change?.by === "seller" && change.status === "pending") {
      title = `Подойдёт другое время?\nБыло: ${change.before ? formatReceivingTime(change.before, zone) : "Время согласуем"}\nПредлагаем: ${formatReceivingTime(change.proposed, zone)}`;
      sound = true;
      step = "time";
      direct = { operation: "time", text: "Подходит", payload: { changeId: change.id } };
    } else
      title =
        change?.by === "buyer" && change.status === "pending"
          ? "Просьба отправлена"
          : change?.status === "kept"
            ? "Время осталось прежним"
            : "Новое время согласовано";
  } else if (kind === "order.rejectProof") {
    if (row.payment_status === "rejected" || work.topUp?.status === "rejected") {
      title = `Чек не подошёл\nПричина: ${finance.receiptReason ?? work.topUp?.reason ?? details?.reason ?? "Проверьте чек"}`;
      sound = true;
      step = "proof";
    }
  } else if (balance.debtMinor && (kind === "debt" || kind === "order.openDebt" || kind === "order.setDeliveryFee")) {
    title = `Доплатите ${money(balance.debtMinor)}`;
    sound = true;
    step = "pay";
  } else if (kind === "paid" || (row.payment_status === "confirmed" && /Payment|Transfer/.test(kind)))
    title = "Оплата подтверждена";
  else if (balance.refundMinor && (kind === "refund" || kind === "order.openRefund"))
    title = `Магазин вернёт вам ${money(balance.refundMinor)}`;
  if (event.demand === "debt" && balance.debtMinor > 0 && row.status !== "cancelled") {
    title = [title, `Доплатите ${money(balance.debtMinor)}`].filter(Boolean).join("\n");
    sound = true;
    step = "pay";
    direct = undefined;
  }
  if (!title) return undefined;
  if (row.status === "cancelled" && details?.reason) title += `\nПричина: ${details.reason}`;
  if (balance.refundMinor && !title.includes("вернёт")) title += `\nМагазин вернёт вам ${money(balance.refundMinor)}`;
  return { title, sound, step, direct };
}
