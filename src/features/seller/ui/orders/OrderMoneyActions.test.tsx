import { expect, it } from "vitest";
import { moneyActions } from "./OrderMoneyActions";

const base: Parameters<typeof moneyActions>[0] = {
  stage: "accepted",
  paymentStatus: "unpaid",
  totalMinor: 184000,
  receipts: [],
  permissions: { payments: true, assembly: true },
  balance: { paidMinor: 0, outstandingMinor: 184000, debtMinor: 0, refundMinor: 0 },
};
it("Т-14/15: receipt takes priority over refund/debt without removing secondary operations", () => {
  const actions = moneyActions({
    ...base,
    paymentStatus: "pending_review",
    receipts: [{ id: "proof", mime: "application/pdf", createdAt: 0 }],
    balance: {
      ...base.balance,
      refundMinor: 16000,
      debtMinor: 84000,
      latestPayment: { method: "cash", amountMinor: 100000 },
    },
  });
  expect(actions.map((item) => item.action)).toEqual([
    "confirmTransfer",
    "markRefundReturned",
    "recordPayment",
    "correctPayment",
    "waiveDue",
  ]);
  expect(moneyActions({ ...base, balance: { ...base.balance, refundMinor: 16000 } })[0].action).toBe(
    "markRefundReturned",
  );
  expect(
    moneyActions({
      ...base,
      paymentStatus: "confirmed",
      balance: {
        ...base.balance,
        outstandingMinor: 0,
        paidMinor: 184000,
        latestPayment: { method: "cash", amountMinor: 184000 },
      },
    }).map((item) => item.action),
  ).toEqual(["correctPayment", "recordPayment"]);
});
it("Т-16: zero and missing money permission create no fictitious payment; old receipt remains available", () => {
  expect(moneyActions({ ...base, totalMinor: 0, balance: { ...base.balance, outstandingMinor: 0 } })).toEqual([]);
  expect(moneyActions({ ...base, permissions: { ...base.permissions, payments: false } })).toEqual([]);
  expect(
    moneyActions({
      ...base,
      totalMinor: 0,
      paymentStatus: "confirmed",
      balance: { ...base.balance, outstandingMinor: 0 },
      receipts: [{ id: "proof", mime: "application/pdf", createdAt: 0 }],
    }),
  ).toEqual([{ action: "confirmTransfer", label: "Просмотр чеков" }]);
});
