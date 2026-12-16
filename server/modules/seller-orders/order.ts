import type { SellerOrder, SellerOrderEvent } from "../../../src/shared/contracts/seller-order";
import { defaultShopTimeZone } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import type { Seller } from "../../auth/roles";
import { cashbackReturnUnits } from "../cashback/returns";
import { currentCashbackSnapshot } from "../cashback/state";
import { currentPhotosSql, orderPhotoLinesSql, type PhotoSource, presentOrderPhotos } from "../catalog/current-photos";
import { type OrderRow, unpackOrder } from "../checkout/buyer-orders";
import { openOrderRefund } from "../checkout/order-refund";
import { orderBalance, orderFinance, orderWorkflow } from "../checkout/order-workflow";
import { orderComposition, orderTimeChange } from "../order-changes/state";
import { availableOrderRefund, expectedCashbackReturn } from "./refunds";

const moneyEvents = new Set([
  "order.openRefund",
  "order.returnCashback",
  "order.markRefundReturned",
  "order.refundDetails",
  "order.recordPayment",
  "order.correctPayment",
  "order.confirmTransfer",
  "order.rejectProof",
  "order.waiveDue",
]);

export function withoutSellerPaymentData(order: SellerOrder): SellerOrder {
  const {
    refund: _refund,
    returnedMinor: _returned,
    availableRefundMinor: _available,
    cashbackReturnUnits: _bonusReturn,
    transferReview: _review,
    ...safe
  } = order;
  if (safe.composition) {
    const { paidMinor: _paid, refundMinor: _owing, topUpMinor: _topUp, ...totals } = safe.composition.totals;
    safe.composition = { ...safe.composition, totals };
  }
  return {
    ...safe,
    receipts: [],
    topUp: undefined,
    topUpPayment: undefined,
    events: safe.events
      .filter((event) => !moneyEvents.has(event.event))
      .map((event) => {
        if (event.event !== "composition.applied" || !event.details) return event;
        const details = JSON.parse(event.details);
        if (details.by !== "buyer") return event;
        const { totals: _totals, ...visible } = details;
        return { ...event, details: JSON.stringify(visible) };
      }),
    balance: { paidMinor: 0, outstandingMinor: 0, debtMinor: 0, refundMinor: 0 },
    paymentRequired: order.paymentRequired ?? order.balance.outstandingMinor > 0,
    permissions: { ...order.permissions, payments: false },
  };
}

export function sellerOrderRow(storage: DurableObjectStorage, number: number) {
  const row = storage.sql
    .exec<OrderRow>(
      `SELECT customer,number,created_at,status,payment_status,version,proof_media_id,snapshot,fulfillment_state,${currentPhotosSql(orderPhotoLinesSql)} AS currentPhotos FROM orders WHERE number=?`,
      number,
    )
    .toArray()[0];
  if (!row) throw new ApiError("NOT_FOUND", "Заказ недоступен");
  return row;
}

export function sellerOrder(
  storage: DurableObjectStorage,
  number: number,
  actor: Seller,
  timeZone = defaultShopTimeZone,
  photos?: PhotoSource,
): SellerOrder {
  const row = sellerOrderRow(storage, number);
  const saved = unpackOrder(row);
  const { seatReserved: _seat, reservedStock: _stock, customerNameKey: _nameKey, ...snapshot } = saved;
  const state = orderWorkflow(row);
  const finance = orderFinance(state, snapshot, row.payment_status);
  const permissions = {
    chat: actor.role === "owner" || actor.permissions.includes("chat"),
    assembly: actor.role === "owner" || actor.permissions.includes("assembly"),
    payments: actor.role === "owner" || actor.permissions.includes("payments"),
  };
  const events = storage.sql
    .exec<SellerOrderEvent>(
      "SELECT id,actor,event,created_at AS createdAt,reason,details FROM buyer_order_events WHERE order_number=? AND event NOT IN ('chat.buyer','chat.seller') ORDER BY id DESC LIMIT 100",
      number,
    )
    .toArray();
  const topProof = state.topUp?.proof ?? null;
  const latestProof = row.payment_status === "pending_review" ? row.proof_media_id : (topProof ?? row.proof_media_id);
  const receipts = permissions.payments
    ? storage.sql
        .exec<{ id: string; createdAt: number; mime: string }>(
          `SELECT id, created_at AS createdAt, mime FROM media
       WHERE status='attached' AND ready=1 AND purpose='receipt'
       AND (id=? OR id=? OR id IN (SELECT media_id FROM order_receipt_history WHERE order_number=?))
       ORDER BY id=? DESC, created_at DESC LIMIT 100`,
          row.proof_media_id,
          topProof,
          number,
          latestProof,
        )
        .toArray()
    : [];
  const balance = orderBalance(finance, snapshot.totalMinor, row.status);
  const contact = storage.sql
    .exec<{ id: string; username: string | null }>(
      "SELECT r.id,c.telegram_username AS username FROM customer_refs r LEFT JOIN carts c ON c.customer=r.subject WHERE r.subject=?",
      row.customer,
    )
    .one();
  const refund = openOrderRefund(finance, number, snapshot.totalMinor, row.status);
  if (refund) refund.cashbackMinor = expectedCashbackReturn(storage, row, snapshot, finance);
  const result: SellerOrder = {
    ...snapshot,
    cashback: currentCashbackSnapshot(storage, number, snapshot, finance.salesRefund),
    customerId: contact.id,
    telegramUsername: contact.username,
    number,
    stage: row.status,
    revision: row.version,
    createdAt: row.created_at,
    paymentStatus: row.payment_status,
    composition: orderComposition({ row, snapshot, work: state }, permissions.payments),
    timeChange: orderTimeChange(row, state),
    topUpPayment: balance.debtMinor > 0 && permissions.payments ? state.topUpPayment : undefined,
    topUp: balance.debtMinor > 0 && permissions.payments ? state.topUp : undefined,
    packed: state.packed ?? [],
    handedOff: state.handedOff ?? false,
    readyForPickup: state.readyForPickup ?? false,
    deliveryAssigned: finance.deliveryAssigned ?? false,
    timeZone,
    permissions,
    events,
    balance,
    paymentRequired: balance.outstandingMinor > 0,
    receipts,
    ...(permissions.payments && {
      refund,
      cashbackReturnUnits: row.status === "completed" ? cashbackReturnUnits(storage, number) : undefined,
      availableRefundMinor: availableOrderRefund(row, saved, finance),
      returnedMinor: finance.returnedMinor || undefined,
    }),
  };
  if (actor.role !== "owner" && !actor.permissions.includes("orders"))
    return {
      ...result,
      paymentOnly: true,
      customerId: "",
      customerName: undefined,
      phone: null,
      telegramUsername: undefined,
      lines: [],
      composition: undefined,
      timeChange: undefined,
      time: null,
      regularSelection: undefined,
      cashback: undefined,
      adjustments: undefined,
      favoriteProduct: undefined,
      compositionConditions: undefined,
      receiving: { mode: "pickup" },
      fulfillment: { available: true, mode: "pickup", pickup: { address: "", hours: "" } },
      events: result.events.filter((e) => moneyEvents.has(e.event)),
      permissions: { ...result.permissions, assembly: false, chat: false },
    };
  const visible = permissions.payments ? result : withoutSellerPaymentData(result);
  return photos ? presentOrderPhotos(photos, visible, row.currentPhotos) : visible;
}
