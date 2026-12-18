import * as xlsx from "@e965/xlsx";
import { beforeAll, expect, it } from "vitest";
import type { OrderSnapshot } from "../../../src/shared/contracts/checkout";
import { calendarDate, shopDateTime, shopDayStart } from "../../../src/shared/datetime";
import { getAuth, sellerFixture } from "../../testing/auth";
import { signIn, snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { encodeCashbackJson } from "../cashback/encoding";
import { catalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
async function savedOrder(
  input: OrderSnapshot,
  finance: object,
  at = Date.parse("2026-12-18T12:00:00Z"),
  status = "completed",
  payment = "confirmed",
) {
  const buyer = await signIn("+84912345678");
  const result = await catalogSql(
    "INSERT INTO orders(customer,created_at,status,payment_status,snapshot,fulfillment_state,placed_snapshot) VALUES(?,?,?,?,?,?,?) RETURNING number",
    buyer.subject,
    at,
    status,
    payment,
    encodeCashbackJson(input),
    JSON.stringify({ finance }),
    JSON.stringify(snapshot),
  );
  return Number(result[0].number);
}
async function exported(from = "2026-12-18", to = from) {
  const seller = await sellerFixture("korzina-demo-lavka");
  const response = await getAuth(`/api/seller/tables/orders?store=lavka&from=${from}&to=${to}`, seller.headers);
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  const bytes = await response.arrayBuffer();
  const book = xlsx.read(bytes, { type: "array" });
  const rows = xlsx.utils.sheet_to_json<Record<string, string | number>>(book.Sheets.Заказы);
  const lines = xlsx.utils.sheet_to_json<Record<string, string | number>>(book.Sheets.Позиции);
  return { rows, lines, bytes };
}
const finance = (paidMinor: number, returnedMinor = 0) => ({
  paidMinor,
  returnedMinor,
  waivedMinor: 0,
  debtOpened: true,
});
const rub = (items = 90000, total = 95000): OrderSnapshot => ({
  ...snapshot,
  currency: "RUB",
  itemsBeforeDiscountMinor: 100000,
  itemsMinor: items,
  deliveryMinor: 5000,
  totalMinor: total,
  customerName: "=Учебный покупатель",
  phone: "+79991234567",
  fulfillment: { mode: "delivery", available: true, inZone: true, payee: "shop", tariff: "fixed", feeMinor: 5000 },
  receiving: { mode: "delivery", address: "Учебный адрес" },
  lines: [{ ...snapshot.lines[0], priceMinor: 100000, totalMinor: items, promoSavingsMinor: 100000 - items }],
});
it("ST-10: current agreed composition, top-ups and actual/pending refund without double counting", async () => {
  const numbers = [
    await savedOrder(rub(), finance(95000)),
    await savedOrder(
      {
        ...rub(96900, 101900),
        itemsBeforeDiscountMinor: 106900,
        lines: [{ ...rub().lines[0], priceMinor: 106900, totalMinor: 96900 }],
      },
      finance(101900),
    ),
    await savedOrder(
      {
        ...rub(90900, 95900),
        itemsBeforeDiscountMinor: 100900,
        lines: [{ ...rub().lines[0], priceMinor: 100900, totalMinor: 90900 }],
      },
      finance(101900, 6000),
    ),
    await savedOrder(
      { ...rub(90900, 95900), itemsBeforeDiscountMinor: 100900 },
      { ...finance(101900), refund: { id: "pending", remainingMinor: 6000 } },
    ),
  ];
  const { rows } = await exported();
  const selected = numbers.map((n) => rows.find((r) => r["Номер заказа"] === n));
  expect(selected[0]).toMatchObject({ "Сумма товаров": 1000, Скидки: 100, Итог: 950, "Оплачено деньгами": 950 });
  expect(selected[1]).toMatchObject({ Итог: 1019, "Оплачено деньгами": 1019, "Открытые доплаты": 0 });
  expect(selected[2]).toMatchObject({
    Итог: 959,
    "Оплачено деньгами": 1019,
    "Возвращено деньгами": 60,
    "Текущий долг": 0,
  });
  expect(selected[3]).toMatchObject({ "Возвращено деньгами": 0, "Ожидает возврата": 60 });
});
it("ST-11/12: exact RUB/VND line discounts, cashback payment, pending proof and cancelled facts", async () => {
  const base = rub(29003, 29003);
  Object.assign(base, {
    itemsBeforeDiscountMinor: 30003,
    deliveryMinor: 0,
    fulfillment: snapshot.fulfillment,
    receiving: snapshot.receiving,
    lines: [{ ...snapshot.lines[0], quantity: 3, priceMinor: 10001, totalMinor: 29003, promoSavingsMinor: 1000 }],
  });
  const rubNumber = await savedOrder(base, finance(29003));
  const vndNumber = await savedOrder(
    {
      ...base,
      currency: "VND",
      itemsBeforeDiscountMinor: 300003,
      itemsMinor: 290003,
      totalMinor: 290003,
      lines: [{ ...base.lines[0], priceMinor: 100001, totalMinor: 290003, promoSavingsMinor: 10000 }],
    },
    finance(290003),
  );
  const bonus = {
    ...base,
    itemsBeforeDiscountMinor: 10000,
    itemsMinor: 8000,
    totalMinor: 8000,
    cashback: {
      programRevision: 1,
      rateBps: 0,
      limitBps: 2000,
      mode: "spend" as const,
      spendMinor: 2000,
      earnMinor: 0,
      units: [
        {
          id: "sku-01:0",
          variantId: "sku-01",
          unitIndex: 0,
          goodsMinor: 10000,
          spendMinor: 2000,
          moneyMinor: 8000,
          eligible: true,
        },
      ],
    },
    lines: [{ ...base.lines[0], quantity: 1, priceMinor: 10000, totalMinor: 8000, promoSavingsMinor: 0 }],
  };
  const bonusNumber = await savedOrder(bonus, finance(8000));
  const unconfirmed = await savedOrder(base, finance(0), undefined, "placed", "pending_review");
  const cancelled = await savedOrder(base, finance(29003, 29003), undefined, "cancelled");
  const { rows, lines } = await exported();
  expect(lines.find((r) => r["Номер заказа"] === rubNumber)).toMatchObject({
    "Сумма до скидки": 300.03,
    "Скидка позиции": 10,
    "Итог позиции": 290.03,
  });
  expect(lines.find((r) => r["Номер заказа"] === vndNumber)).toMatchObject({
    "Сумма до скидки": 300003,
    "Скидка позиции": 10000,
    "Итог позиции": 290003,
  });
  expect(rows.find((r) => r["Номер заказа"] === bonusNumber)).toMatchObject({
    Скидки: 0,
    Итог: 100,
    "Оплачено деньгами": 80,
    "Оплачено кэшбэком": 20,
  });
  expect(lines.find((r) => r["Номер заказа"] === bonusNumber)).toMatchObject({
    "Скидка позиции": 0,
    "Итог позиции": 100,
  });
  expect(rows.find((r) => r["Номер заказа"] === unconfirmed)).toMatchObject({ "Оплачено деньгами": 0 });
  expect(rows.find((r) => r["Номер заказа"] === cancelled)).toMatchObject({
    Итог: 290.03,
    "Возвращено деньгами": 290.03,
  });
  const book = xlsx.read((await exported()).bytes, { type: "array" });
  const textCells = Object.values(book.Sheets.Заказы).filter(
    (c) => typeof c === "object" && c?.v === "=Учебный покупатель",
  );
  expect(textCells.length).toBeGreaterThan(0);
  expect(textCells.every((c) => c.t === "s" && !c.f)).toBe(true);
});
it("ST-12: calendar boundaries and DST are inclusive/exclusive; no file for empty period", async () => {
  const zone = "America/New_York",
    date = "2026-03-08";
  const from = shopDayStart(date, zone),
    to = shopDayStart(calendarDate(date, 1), zone);
  expect(to - from).toBe(23 * 60 * 60 * 1000);
  expect(shopDateTime(from - 1, zone).date).toBe("2026-03-07");
  expect(shopDateTime(to - 1, zone).date).toBe(date);
  const seller = await sellerFixture("korzina-demo-lavka");
  const empty = await getAuth("/api/seller/tables/orders?store=lavka&from=2099-01-01&to=2099-01-01", seller.headers);
  expect(await empty.json()).toEqual({ empty: true, message: "Заказов за этот период нет" });
  expect(
    (await getAuth("/api/seller/tables/orders?store=lavka&from=2026-02-30&to=2026-03-01", seller.headers)).status,
  ).toBe(400);
});

it("ST-11/14: a value Excel cannot represent fails without a partial private file", async () => {
  const huge = structuredClone(snapshot);
  huge.currency = "RUB";
  huge.itemsMinor = Number.MAX_SAFE_INTEGER;
  huge.totalMinor = Number.MAX_SAFE_INTEGER;
  huge.lines = [{ ...huge.lines[0], priceMinor: Number.MAX_SAFE_INTEGER, totalMinor: Number.MAX_SAFE_INTEGER }];
  await savedOrder(huge, finance(0));
  const seller = await sellerFixture("korzina-demo-lavka");
  const response = await getAuth("/api/seller/tables/orders?store=lavka&from=2026-12-18&to=2026-12-18", seller.headers);
  expect(response.status).toBe(400);
  expect(response.headers.get("Content-Disposition")).toBeNull();
  expect(await response.json()).toMatchObject({ error: { message: "Сумма слишком велика для точного файла Excel" } });
});
