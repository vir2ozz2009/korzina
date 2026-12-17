import { formatMinor } from "../../../src/shared/money";
import { type OrderRow, unpackOrder } from "../checkout/buyer-orders";
import { orderBalance, orderFinance, orderWorkflow } from "../checkout/order-workflow";
import type { Button, CardContext } from "./notification-model";

export function paymentSummary(row: OrderRow, includeBalance: boolean) {
  const snapshot = unpackOrder(row),
    work = orderWorkflow(row);
  const pending = row.payment_status === "pending_review" || work.topUp?.status === "pending_review";
  const lines = [
    `${formatMinor(snapshot.totalMinor, snapshot.currency)} · ${pending ? "Чек на проверке" : row.payment_status === "confirmed" ? "Оплата подтверждена" : "Не оплачен"}`,
  ];
  if (includeBalance) {
    const balance = orderBalance(orderFinance(work, snapshot, row.payment_status), snapshot.totalMinor, row.status);
    if (balance.debtMinor) lines.push(`К доплате · ${formatMinor(balance.debtMinor, snapshot.currency)}`);
    if (balance.refundMinor) lines.push(`К возврату · ${formatMinor(balance.refundMinor, snapshot.currency)}`);
  }
  return lines;
}
export function morningCard(row: OrderRow, context: CardContext, open: Button) {
  const snapshot = unpackOrder(row);
  const place =
    snapshot.receiving.mode === "pickup" && snapshot.fulfillment.mode === "pickup"
      ? snapshot.fulfillment.pickup.address
      : snapshot.receiving.mode === "delivery"
        ? snapshot.receiving.address
        : "";
  return {
    text: [
      context.name,
      `Заказ №${row.number}`,
      [
        `Сегодня ${snapshot.time?.slotId?.replace("-", "–") || "в течение дня"}`,
        snapshot.receiving.mode === "pickup" ? "Самовывоз" : "Доставка",
        place,
      ]
        .filter(Boolean)
        .join(" · "),
      ...paymentSummary(row, false),
    ].join("\n"),
    reply_markup: { inline_keyboard: [[open]] },
    sound: false,
    newCard: true,
    revision: row.version,
  };
}
