import { describe, expect, it } from "vitest";
import { noMoneyRefund } from "./order-actions";

const order = (patch: Partial<Parameters<typeof noMoneyRefund>[0]> = {}) => ({
  totalMinor: 8_000_000,
  paymentStatus: "unpaid",
  balance: { paidMinor: 0, refundMinor: 0 },
  ...patch,
});

describe("noMoneyRefund · D-13.2-01", () => {
  it("неоплаченный заказ — пояснение «возврата денег нет»", () => {
    expect(noMoneyRefund(order())).toBe(true);
    expect(noMoneyRefund(order({ paymentStatus: "rejected" }))).toBe(true);
  });
  it("полученные или проверяемые деньги, возврат и бонусная оплата — без пояснения", () => {
    expect(noMoneyRefund(order({ balance: { paidMinor: 100, refundMinor: 0 } }))).toBe(false);
    expect(noMoneyRefund(order({ balance: { paidMinor: 0, refundMinor: 100 } }))).toBe(false);
    expect(noMoneyRefund(order({ returnedMinor: 100 }))).toBe(false);
    expect(noMoneyRefund(order({ paymentStatus: "pending_review" }))).toBe(false);
    expect(noMoneyRefund(order({ paymentStatus: "confirmed" }))).toBe(false);
    expect(noMoneyRefund(order({ totalMinor: 0 }))).toBe(false);
  });
  it("чек доплаты на проверке — без утверждения об отсутствии оплаты", () => {
    expect(noMoneyRefund({ ...order(), topUp: { id: "top-up-18", status: "pending_review" } })).toBe(false);
  });
});
