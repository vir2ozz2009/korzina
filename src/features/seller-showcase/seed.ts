import type { PromoOffer } from "../../shared/contracts/promo";
import type { SellerProduct } from "../../shared/contracts/seller-catalog";
import type { SellerOrder } from "../../shared/contracts/seller-order";
import { calendarDate, shopDateTime } from "../../shared/datetime";

export const zone = "Europe/Moscow";
const photo = {
  src: "/assets/catalog/milk-17d18e5d1f46-400.webp",
  srcSet: "",
  original: { src: "/assets/catalog/milk-17d18e5d1f46-400.webp", width: 400, height: 400 },
  width: 400,
  height: 400,
};
export function seed(now = Date.now(), version = 3) {
  const products: SellerProduct[] = [
    ["milk", "Молоко", "1 л", "milk-17d18e5d1f46"],
    ["curd", "Творог", "250 г", "curd-712a7cd13044"],
    ["croissant", "Круассан", "1 шт", "croissant-dff64e026710"],
  ].map(([id, name, unit, asset], index) => ({
    id,
    name,
    unit,
    status: "selling",
    revision: 0,
    salePause: null,
    description: "Учебный товар",
    ingredients: "",
    storageNotes: "",
    categoryId: null,
    brandId: null,
    recommendations: "auto",
    recommendationIds: [],
    variants: [
      {
        id: `${id}-unit`,
        name: unit,
        priceMinor: index ? 18000 : 12000,
        oldPriceMinor: null,
        stock: 12,
        stockRevision: 0,
        purchased: 0,
        visible: true,
        salePause: null,
      },
    ],
    photos: [
      {
        id: `${id}-photo`,
        image: {
          ...photo,
          src: `/assets/catalog/${asset}-400.webp`,
          original: { src: `/assets/catalog/${asset}-400.webp`, width: 400, height: 400 },
        },
      },
    ],
  }));
  const orders: SellerOrder[] = (["placed", "accepted", "ready", "completed"] as const).map((stage, index) => ({
    number: 101 + index,
    customerId: `example-person-${index}`,
    customerName: ["Анна", "Борис", "Вера", "Глеб"][index],
    stage,
    revision: 0,
    currency: "RUB",
    createdAt: now - (index + 1) * 60000,
    timeZone: zone,
    itemsMinor: 24000,
    deliveryMinor: 0,
    totalMinor: 24000,
    receiving: { mode: "pickup" },
    fulfillment: { mode: "pickup", available: true, pickup: { address: "Учебный магазин", hours: "09:00–21:00" } },
    time: { mode: "day", date: shopDateTime(now, zone).date },
    phone: null,
    telegramLinked: false,
    payment: "cash",
    paymentStatus: "confirmed",
    lines: [
      {
        lineId: "milk-line",
        variantId: "milk-unit",
        productId: "milk",
        name: "Молоко",
        unit: "1 л",
        quantity: 2,
        priceMinor: 12000,
        totalMinor: 24000,
        image: photo,
      },
    ],
    packed: ["ready", "completed"].includes(stage) ? ["milk-line"] : [],
    events: [
      {
        id: 1,
        actor: "Покупатель",
        event: "placed",
        createdAt: now - (index + 1) * 60000,
        reason: null,
        details: null,
      },
    ],
    receipts: [],
    handedOff: stage === "completed",
    readyForPickup: stage === "ready",
    deliveryAssigned: false,
    balance: { paidMinor: 24000, outstandingMinor: 0, debtMinor: 0, refundMinor: 0 },
    permissions: { assembly: true, payments: true, chat: false },
  }));
  if (version >= 2) {
    const today = shopDateTime(now, zone).date;
    const times = ["18:00-20:00", "12:00-14:00", "16:00-18:00", "10:00-12:00"];
    for (const [i, order] of orders.entries()) {
      order.time = { date: calendarDate(today, i === 3 ? -2 : 0), slotId: times[i] };
      if (i === 3) {
        order.createdAt = now - 3 * 86400000;
        order.events[0].createdAt = order.createdAt;
      }
    }
    const extra = (number: number, name: string, stage: SellerOrder["stage"], offset: number, slotId: string) => {
      const order: SellerOrder = structuredClone(orders[0]);
      order.number = number;
      order.customerId = `example-person-${number}`;
      order.customerName = name;
      order.stage = stage;
      order.time = { date: calendarDate(today, offset), slotId };
      order.createdAt = now - (Math.abs(offset) + 1) * 86400000;
      order.events[0].createdAt = order.createdAt;
      order.packed = ["ready", "cancelled"].includes(stage) ? ["milk-line"] : [];
      order.readyForPickup = stage === "ready";
      return order;
    };
    const overdue = extra(105, "Дина", "accepted", -1, "10:00-12:00");
    const unpaid = extra(106, "Егор", "ready", 0, "18:00-20:00");
    unpaid.paymentStatus = "unpaid";
    unpaid.balance = { paidMinor: 0, outstandingMinor: 24000, debtMinor: 24000, refundMinor: 0 };
    const refund = extra(107, "Жанна", "cancelled", -1, "14:00-16:00");
    refund.balance.refundMinor = 24000;
    refund.refund = { id: "example-refund-107", amountMinor: 24000, needsAllocation: false };
    refund.events.push({
      id: 2,
      actor: "Продавец",
      event: "order.cancel",
      createdAt: now - 60000,
      reason: "Покупатель отменил заказ",
      details: null,
    });
    orders.push(overdue, unpaid, refund, extra(108, "Ирина", "placed", 1, "10:00-12:00"));
  }
  if (version >= 3) {
    for (const order of orders.filter((o) => [102, 103, 108].includes(o.number))) {
      order.receiving = { mode: "delivery", address: "Учебная улица, 10", apartment: "5" };
      order.fulfillment = {
        mode: "delivery",
        available: true,
        inZone: true,
        payee: "shop",
        tariff: "free",
        feeMinor: 0,
      };
      order.readyForPickup = false;
    }
  }
  const offers: PromoOffer[] = ["active", "disabled"].map((status, index) => ({
    id: `offer-${index + 1}`,
    revision: 0,
    status: status as PromoOffer["status"],
    terms: {
      name: index ? "Скидка 5% от 300 ₽" : "Скидка от 500 ₽",
      kind: "automatic",
      discount: { type: "percent", value: index ? 500 : 1000 },
      scope: { type: "all" },
      confirmed: false,
      publicInCart: true,
      minimumMinor: index ? 30000 : 50000,
    },
    used: 0,
    orders: 0,
    savingsMinor: 0,
  }));
  return { products, orders, offers };
}
export type ExampleData = ReturnType<typeof seed>;
