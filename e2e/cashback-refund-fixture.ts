import type { Page } from "@playwright/test";
import type { SellerOrder } from "../src/shared/contracts/seller-order";

export async function cashbackRefundFixture(page: Page, bonusOnly = false) {
  const commands: Record<string, unknown>[] = [];
  const previews: Record<string, unknown>[] = [];
  const pickup = { address: "Учебный магазин", hours: "09:00–20:00" };
  const order: SellerOrder = {
    number: 98,
    revision: 1,
    createdAt: 1796083200000,
    customerId: "",
    customerName: "Учебный покупатель",
    stage: "completed",
    paymentStatus: "confirmed",
    payment: "cash",
    currency: "RUB",
    itemsMinor: bonusOnly ? 0 : 80000,
    itemsBeforeDiscountMinor: bonusOnly ? 10000 : 100000,
    totalMinor: bonusOnly ? 0 : 80000,
    deliveryMinor: 0,
    receiving: { mode: "pickup" },
    fulfillment: { available: true, mode: "pickup", pickup },
    time: null,
    phone: null,
    telegramLinked: true,
    timeZone: "UTC",
    packed: [],
    handedOff: true,
    readyForPickup: true,
    deliveryAssigned: true,
    events: [],
    receipts: [],
    permissions: { assembly: true, payments: true },
    availableRefundMinor: bonusOnly ? 0 : 80000,
    balance: { paidMinor: bonusOnly ? 0 : 80000, outstandingMinor: 0, debtMinor: 0, refundMinor: 0 },
    lines: [
      {
        image: null,
        variantId: "milk",
        productId: "milk",
        name: "Молоко",
        unit: "1 л",
        quantity: 1,
        priceMinor: bonusOnly ? 10000 : 60000,
        totalMinor: bonusOnly ? 0 : 48000,
      },
      ...(!bonusOnly
        ? [
            {
              image: null,
              variantId: "bread",
              productId: "bread",
              name: "Хлеб",
              unit: "шт",
              quantity: 1,
              priceMinor: 40000,
              totalMinor: 32000,
            },
          ]
        : []),
    ],
    cashback: {
      programRevision: 1,
      rateBps: 500,
      limitBps: bonusOnly ? 10000 : 2000,
      mode: "spend",
      spendMinor: bonusOnly ? 10000 : 20000,
      earnMinor: 0,
      reservedMinor: 0,
      spentMinor: bonusOnly ? 10000 : 20000,
      restoredMinor: 0,
      units: [
        {
          id: "milk:0",
          variantId: "milk",
          unitIndex: 0,
          goodsMinor: bonusOnly ? 10000 : 60000,
          spendMinor: bonusOnly ? 10000 : 12000,
          moneyMinor: bonusOnly ? 0 : 48000,
          eligible: true,
        },
      ],
    },
    ...(bonusOnly && { cashbackReturnUnits: [{ id: "milk:0", variantId: "milk", unitIndex: 0, spendMinor: 10000 }] }),
  };
  const shop = {
    id: "fixture",
    slug: "test2",
    name: "Учебный магазин",
    status: "active",
    role: "owner",
    promotions: true,
    permissions: ["orders", "payments"],
    timeZone: "UTC",
  };
  await page.route(/\/api\/seller\//u, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/seller/cabinet")
      return route.fulfill({ json: { telegramId: "fixture", current: shop, shops: [shop] } });
    if (path === "/api/seller/orders/98/refund-preview") {
      previews.push(route.request().postDataJSON());
      return route.fulfill({ json: { revision: order.revision, amountMinor: 48000, cashbackMinor: 12000 } });
    }
    if (path === "/api/seller/orders/98/transition") {
      const input = route.request().postDataJSON();
      commands.push(input);
      order.revision++;
      if (input.action === "openRefund") {
        order.refund = { id: "refund-98", amountMinor: 48000, needsAllocation: false, cashbackMinor: 12000 };
        order.balance.refundMinor = 48000;
        order.availableRefundMinor = 0;
      }
      if (input.action === "markRefundReturned") {
        order.refund = undefined;
        order.balance.refundMinor = 0;
        order.returnedMinor = 48000;
        if (order.cashback) order.cashback.restoredMinor = 12000;
      }
      if (input.action === "returnCashback") {
        order.cashbackReturnUnits = [];
        if (order.cashback) {
          order.cashback.spentMinor = 0;
          order.cashback.restoredMinor = 10000;
        }
      }
      return route.fulfill({ json: order });
    }
    if (path === "/api/seller/orders/98") return route.fulfill({ json: order });
    if (path === "/api/seller/orders/badge") return route.fulfill({ json: { rev: 1, count: 0 } });
    return route.fulfill({ json: {} });
  });
  return { commands, previews };
}
