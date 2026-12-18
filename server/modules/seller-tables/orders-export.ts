import { calendarDate, defaultShopTimeZone, shopDateTime, shopDayStart } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import { addMinor, minorInput, multiplyMinor, subtractMinor } from "../../../src/shared/money";
import type { ShopEnv } from "../../shop/env";
import { decodeCashbackJson } from "../cashback/encoding";
import type { CashbackOrderState } from "../cashback/state";
import type { OrderRow } from "../checkout/buyer-orders";
import { orderSnapshot } from "../checkout/order-snapshot";
import { orderBalance, orderFinance, orderWorkflow } from "../checkout/order-workflow";
import { workbookLibrary, writeWorkbook } from "./workbook";

const orderHeaders = [
  "Номер заказа",
  "Дата и время",
  "Статус исполнения",
  "Статус оплаты/возврата",
  "Получение",
  "Имя",
  "Телефон",
  "Валюта",
  "Сумма товаров",
  "Скидки",
  "Товары после скидок",
  "Доставка магазину",
  "Статус доставки магазину",
  "Доставка курьеру",
  "Статус доставки курьеру",
  "Итог",
  "Выбранный способ оплаты",
  "Способы подтверждённых поступлений",
  "Оплачено деньгами",
  "Оплачено кэшбэком",
  "Возвращено деньгами",
  "Восстановлено кэшбэка",
  "Ожидает возврата",
  "Открытые доплаты",
  "Текущий долг",
  "Переплата",
  "Магазин",
  "Период",
  "Сформировано",
];
const lineHeaders = [
  "Номер заказа",
  "Номер позиции",
  "Название",
  "Фасовка",
  "Количество",
  "Цена до скидки",
  "Сумма до скидки",
  "Скидка позиции",
  "Итог позиции",
  "Валюта",
  "Магазин",
  "Период",
  "Сформировано",
];
const stage: Record<string, string> = {
  placed: "Новый",
  accepted: "Принят",
  ready: "Готов",
  handed: "Передан",
  completed: "Завершён",
  cancelled: "Отменён",
};
const payment: Record<string, string> = {
  unpaid: "Не оплачен",
  pending_review: "На проверке",
  confirmed: "Оплачен",
  rejected: "Чек отклонён",
};
const method = (v: string) => (v === "cash" ? "Наличные" : v === "transfer" ? "Перевод" : "Не указан");
function localInstant(now: number, timeZone: string) {
  const clock = shopDateTime(now, timeZone);
  const offset =
    new Intl.DateTimeFormat("en", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(now)
      .find((p) => p.type === "timeZoneName")
      ?.value.replace("GMT", "") || "+00:00";
  return `${clock.date} ${clock.time} UTC${offset}`;
}
export async function exportOrders(env: ShopEnv["Bindings"], period: { from: string; to: string }) {
  const xlsx = await workbookLibrary();
  const { storage } = env,
    timeZone = env.timeZone ?? defaultShopTimeZone;
  const start = shopDayStart(period.from, timeZone),
    end = shopDayStart(calendarDate(period.to, 1), timeZone);
  const orders: (string | number | null)[][] = [orderHeaders],
    lines: (string | number | null)[][] = [lineHeaders];
  // No awaits in this snapshot: purchases, payments and composition commands cannot interleave pages.
  storage.transactionSync(() => {
    const formed = localInstant(Date.now(), timeZone);
    let afterTime = start,
      afterNumber = 0;
    for (;;) {
      const page = storage.sql
        .exec<OrderRow>(
          `SELECT o.number,o.created_at,o.status,o.payment_status,o.snapshot,o.fulfillment_state
       FROM orders o WHERE o.status IN ('completed','cancelled') AND o.created_at>=? AND o.created_at<? AND (o.created_at,o.number)>(?,?)
       UNION ALL SELECT o.number,o.created_at,o.status,o.payment_status,o.snapshot,o.fulfillment_state
       FROM seller_order_index i INDEXED BY seller_orders_stage_time JOIN orders o ON o.number=i.number
       WHERE i.stage IN ('placed','accepted','ready','handed') AND o.created_at>=? AND o.created_at<? AND (o.created_at,o.number)>(?,?)
       ORDER BY created_at,number LIMIT 50`,
          start,
          end,
          afterTime,
          afterNumber,
          start,
          end,
          afterTime,
          afterNumber,
        )
        .toArray();
      if (!page.length) break;
      const ids = JSON.stringify(page.map((r) => r.number));
      const methods = new Map(
        storage.sql
          .exec<{ number: number; methods: string }>(
            `SELECT number,group_concat(DISTINCT method) AS methods
       FROM seller_money_operations WHERE number IN (SELECT value FROM json_each(?)) AND kind='received' AND amount_minor>0 GROUP BY number`,
            ids,
          )
          .toArray()
          .map((r) => [r.number, r.methods]),
      );
      const bonus = new Map(
        storage.sql
          .exec<{ number: number; state: string }>(
            "SELECT number,state FROM cashback_orders WHERE number IN (SELECT value FROM json_each(?))",
            ids,
          )
          .toArray()
          .map((r) => [r.number, decodeCashbackJson<CashbackOrderState>(r.state)]),
      );
      for (const row of page) {
        const snapshot = orderSnapshot(row.snapshot),
          work = orderWorkflow(row),
          finance = orderFinance(work, snapshot, row.payment_status);
        const balance = orderBalance(finance, snapshot.totalMinor, row.status);
        const currency = snapshot.currency;
        const money = (v: number) => Number(minorInput(v, currency).replace(",", "."));
        const cashback = snapshot.cashback?.spendMinor ?? 0;
        const metadata = [env.shop.name, `${period.from} — ${period.to}`, formed];
        const itemsAfter = addMinor(snapshot.itemsMinor, cashback);
        const before =
          snapshot.itemsBeforeDiscountMinor ??
          addMinor(...snapshot.lines.map((l) => multiplyMinor(l.priceMinor, l.quantity)));
        const delivery = snapshot.fulfillment;
        const unknown = delivery.mode === "delivery" && delivery.tariff === "after_order" && !finance.deliveryAssigned;
        const shopDelivery = delivery.mode !== "delivery" || delivery.payee === "shop";
        const fee = delivery.mode === "delivery" ? delivery.feeMinor : 0;
        const receivedMethods =
          methods.get(row.number)?.split(",").filter(Boolean).map(method) ??
          (finance.paidMinor ? [method(finance.latestPayment?.method ?? snapshot.payment)] : []);
        orders.push([
          row.number,
          localInstant(row.created_at, timeZone),
          stage[row.status] ?? row.status,
          [
            payment[row.payment_status] ?? row.payment_status,
            finance.returnedMinor ? "Есть возврат" : "",
            balance.refundMinor ? "Ожидает возврата" : "",
          ]
            .filter(Boolean)
            .join(" · "),
          snapshot.receiving.mode === "delivery" ? "Доставка" : "Самовывоз",
          snapshot.customerName ?? "",
          snapshot.phone ?? "",
          currency,
          money(before),
          money(subtractMinor(before, itemsAfter)),
          money(itemsAfter),
          shopDelivery ? (unknown ? null : money(snapshot.deliveryMinor)) : 0,
          shopDelivery ? (unknown ? "Уточняется" : "Известна") : "Не применяется",
          !shopDelivery ? (unknown ? null : fee === null ? null : money(fee)) : 0,
          !shopDelivery ? (unknown ? "Уточняется" : "Известна") : "Не применяется",
          money(addMinor(itemsAfter, snapshot.deliveryMinor)),
          snapshot.paymentOption?.name ?? method(snapshot.payment),
          [...new Set(receivedMethods)].join(", "),
          money(finance.paidMinor),
          money(bonus.get(row.number)?.spent ?? 0),
          money(finance.returnedMinor),
          money(bonus.get(row.number)?.restored ?? 0),
          money(balance.refundMinor),
          money(work.topUp ? balance.outstandingMinor : 0),
          money(balance.outstandingMinor),
          money(
            Math.max(
              0,
              finance.paidMinor - finance.returnedMinor - (row.status === "cancelled" ? 0 : snapshot.totalMinor),
            ),
          ),
          ...metadata,
        ]);
        for (const [i, line] of snapshot.lines.entries()) {
          const original = multiplyMinor(line.priceMinor, line.quantity);
          // The order stores each line's promotion allocation; cashback is a payment, not a discount.
          const discount =
            line.promoSavingsMinor ??
            Math.max(
              0,
              original -
                line.totalMinor -
                addMinor(
                  ...(snapshot.cashback?.units.filter((u) => u.variantId === line.variantId).map((u) => u.spendMinor) ??
                    []),
                ),
            );
          lines.push([
            row.number,
            i + 1,
            line.name,
            line.unit,
            line.quantity,
            money(line.priceMinor),
            money(original),
            money(discount),
            money(subtractMinor(original, discount)),
            currency,
            ...metadata,
          ]);
        }
        if (lines.length > 100_000 || orders.length > 20_000)
          throw new ApiError("PAYLOAD_TOO_LARGE", "Слишком много заказов. Выберите меньший период");
      }
      const last = page.at(-1);
      afterTime = last?.created_at ?? afterTime;
      afterNumber = last?.number ?? afterNumber;
      if (page.length < 50) break;
    }
  });
  return orders.length === 1
    ? null
    : writeWorkbook(xlsx, [
        { name: "Заказы", rows: orders },
        { name: "Позиции", rows: lines },
      ]);
}
