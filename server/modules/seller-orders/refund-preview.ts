import type { SellerOrderCommand } from "../../../src/shared/contracts/seller-order";
import { ApiError } from "../../../src/shared/errors";
import { previewCashbackMoneyRefund } from "../cashback/returns";
import { unpackOrder } from "../checkout/buyer-orders";
import { orderFinance, orderWorkflow } from "../checkout/order-workflow";
import { sellerOrderRow } from "./order";
import { openSellerRefund, returnSellerRefund } from "./refunds";

type OpenRefund = Extract<SellerOrderCommand, { action: "openRefund" }>;
export function previewSellerRefund(storage: DurableObjectStorage, number: number, input: Omit<OpenRefund, "action">) {
  const row = sellerOrderRow(storage, number);
  if (row.version !== input.expectedRevision)
    throw new ApiError("VERSION_CONFLICT", "Заказ изменился. Проверьте расчёт.");
  const snapshot = unpackOrder(row);
  const finance = orderFinance(orderWorkflow(row), snapshot, row.payment_status);
  const opened = openSellerRefund(row, snapshot, finance, input.amountMinor, input.allocations);
  const returned = returnSellerRefund(row, snapshot, opened, {
    action: "markRefundReturned",
    expectedRevision: row.version,
    amountMinor: input.amountMinor,
    allocations: input.allocations,
  });
  return {
    revision: row.version,
    amountMinor: input.amountMinor,
    cashbackMinor: previewCashbackMoneyRefund(storage, number, snapshot, finance, returned.finance),
  };
}
