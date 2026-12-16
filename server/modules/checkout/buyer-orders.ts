import { eq } from "drizzle-orm";
import type {
  BuyerOrder,
  BuyerOrdersPage,
  OrderStage,
  OrderSummary,
  PaymentState,
} from "../../../src/shared/contracts/buyer-order";
import type { TimeChoice } from "../../../src/shared/contracts/receiving-time";
import { ApiError } from "../../../src/shared/errors";
import { digest } from "../../auth/tokens";
import { revisionResponse } from "../../revisions";
import type { ShopEnv } from "../../shop/env";
import { sessions } from "../../shop/schema";
import { readCustomerWith } from "../auth/service";
import { currentCashbackSnapshot } from "../cashback/state";
import {
  currentPhotosSql,
  currentProductPhotos,
  orderPhotoLinesSql,
  type PhotoSource,
  presentOrderPhotos,
} from "../catalog/current-photos";
import { buyerCompositionAccess, compositionFloor } from "../order-changes/buyer-plan";
import { orderComposition, orderTimeChange } from "../order-changes/state";
import { expectedCashbackReturn } from "../seller-orders/refunds";
import { openOrderRefund } from "./order-refund";
import { orderSnapshot } from "./order-snapshot";
import { orderBalance, orderFinance, orderWorkflow } from "./order-workflow";
import { buyerOrderRevisions } from "./schema";
import { defaultTopUp } from "./top-up-proof";

export type OrderRow = {
  customer: string;
  number: number;
  created_at: number;
  completed_at?: number | null;
  status: OrderStage;
  payment_status: PaymentState;
  version: number;
  proof_media_id: string | null;
  snapshot: string;
  fulfillment_state: string;
  currentPhotos?: string;
};

function isActiveOrder(stage: OrderStage) {
  return stage !== "completed" && stage !== "cancelled";
}

export function buyerOrderRow(storage: DurableObjectStorage, customer: string, number: number) {
  const [row] = storage.sql
    .exec<OrderRow>(
      `SELECT customer,number,created_at,status,payment_status,version,proof_media_id,snapshot,fulfillment_state,${currentPhotosSql(orderPhotoLinesSql)} AS currentPhotos,(SELECT completed_at FROM order_chat c WHERE c.order_number=orders.number) AS completed_at FROM orders WHERE customer=? AND number=?`,
      customer,
      number,
    )
    .toArray();
  if (!row) throw new ApiError("NOT_FOUND", "Заказ недоступен");
  return row;
}

export function unpackOrder(row: Pick<OrderRow, "snapshot">) {
  return orderSnapshot(row.snapshot);
}

export function buyerOrder(row: OrderRow, storage?: DurableObjectStorage, photos?: PhotoSource): BuyerOrder {
  const { seatReserved: _seat, reservedStock: _stock, customerNameKey: _nameKey, ...snapshot } = unpackOrder(row);
  const work = orderWorkflow(row);
  const finance = orderFinance(work, snapshot, row.payment_status);
  const { debtMinor, refundMinor } = orderBalance(finance, snapshot.totalMinor, row.status);
  const payment = snapshot.payment;
  const refund = openOrderRefund(finance, row.number, snapshot.totalMinor, row.status);
  if (refund && storage) refund.cashbackMinor = expectedCashbackReturn(storage, row, snapshot, finance);
  const result: BuyerOrder = {
    ...snapshot,
    cashback: storage ? currentCashbackSnapshot(storage, row.number, snapshot, finance.salesRefund) : snapshot.cashback,
    payment,
    number: row.number,
    createdAt: row.created_at,
    completedAt: row.completed_at ?? undefined,
    stage: row.status,
    version: row.version,
    paymentStatus: row.payment_status,
    compositionAccess: {
      allowed: !buyerCompositionAccess({ row, work, snapshot }),
      reason: buyerCompositionAccess({ row, work, snapshot }),
      floor: compositionFloor({ row, snapshot, work }),
      paidMinor: finance.paidMinor - finance.returnedMinor,
    },
    composition: orderComposition({ row, snapshot, work }),
    timeChange: orderTimeChange(row, work),
    topUpPayment: debtMinor > 0 ? work.topUpPayment : undefined,
    topUp: debtMinor > 0 ? (work.topUp ?? defaultTopUp(row.number)) : undefined,
    canCancel: isActiveOrder(row.status) && row.status !== "handed" && !work.handedOff,
    canReplaceProof:
      row.status !== "cancelled" &&
      (row.payment_status === "pending_review" ||
        row.payment_status === "rejected" ||
        (debtMinor > 0 && (work.topUpPayment ? work.topUpPayment.id !== "cash" : payment === "transfer"))),
    ...(debtMinor > 0 && { debtMinor }),
    ...(refundMinor > 0 && { refundMinor }),
    refund,
    returnedMinor: finance.returnedMinor || undefined,
  };
  return photos ? presentOrderPhotos(photos, result, row.currentPhotos) : result;
}

type SummaryRow = {
  number: number;
  created_at: number;
  status: OrderStage;
  time: string | null;
  total: number;
  currency: string;
  debt: number | null;
  method: "delivery" | "pickup" | null;
  changeId: string | null;
  canEdit: number;
  lines: string | null;
  currentPhotos?: string;
};
const toTime = (value: string | null) => (value ? (JSON.parse(value) as TimeChoice) : null);
const scope = {
  active: "status IN ('placed','accepted','handed','ready')",
  completed: "status IN ('completed','cancelled')",
};

export async function activeBuyerOrders({ db, storage, shop }: ShopEnv["Bindings"], request: Request) {
  const session = await readCustomerWith(request, shop.id, async (sessionId) => {
    // Scope cached badges to the session before reading the current revision.
    const cacheKey = await digest(`active-orders:${shop.id}:${sessionId}`);
    const row = db
      .select({
        subject: sessions.subject,
        kind: sessions.kind,
        expiresAt: sessions.expiresAt,
        revision: buyerOrderRevisions.revision,
      })
      .from(sessions)
      .leftJoin(buyerOrderRevisions, eq(sessions.subject, buyerOrderRevisions.customer))
      .where(eq(sessions.tokenHash, sessionId))
      .get();
    return row && { ...row, cacheKey: BigInt(`0x${cacheKey.slice(0, 16)}`) };
  });
  if (!session) throw new ApiError("UNAUTHORIZED", "Войдите в магазин");
  const revision = `2.${session.cacheKey}.${session.revision ?? 0}`;
  return revisionResponse(request, revision, () => {
    const rows = storage.sql
      .exec<Pick<SummaryRow, "number" | "status" | "time" | "debt" | "currency" | "method" | "changeId" | "canEdit">>(
        `SELECT number,status,json_extract(snapshot,'$.time') AS time,
        (status IN ('placed','accepted') AND json_type(snapshot,'$.minimumMinor') IS NOT NULL
         AND COALESCE(json_extract(fulfillment_state,'$.handedOff'),0)=0) AS canEdit,
        json_extract(fulfillment_state,'$.debtMinor') AS debt,json_extract(snapshot,'$.currency') AS currency,
        json_extract(snapshot,'$.receiving.mode') AS method,
        CASE WHEN json_extract(fulfillment_state,'$.composition.expiresAt') IS NOT NULL
          AND status IN ('placed','accepted','ready') THEN json_extract(fulfillment_state,'$.composition.id') END AS changeId
       FROM orders WHERE customer=? AND (${scope.active} OR (status='completed' AND json_extract(fulfillment_state,'$.debtMinor')>0)) ORDER BY number DESC`,
        session.subject,
      )
      .toArray();
    return {
      count: rows.length,
      lastCompletedNumber:
        storage.sql
          .exec<{ number: number }>(
            "SELECT number FROM orders WHERE customer=? AND status='completed' ORDER BY number DESC LIMIT 1",
            session.subject,
          )
          .toArray()[0]?.number ?? null,
      orders: rows.map((row) => ({
        number: row.number,
        stage: row.status,
        canEdit: !!row.canEdit,
        time: toTime(row.time),
        ...(row.method && { method: row.method }),
        ...(row.changeId && { changeId: row.changeId }),
        ...(row.debt && { debtMinor: row.debt, currency: row.currency }),
      })),
    };
  });
}

export function buyerOrdersPage(
  storage: DurableObjectStorage,
  customer: string,
  tab: keyof typeof scope,
  cursor?: string,
  photos?: PhotoSource,
): BuyerOrdersPage {
  const match = cursor?.match(/^(active|completed)\.(\d+)$/u);
  if (cursor && (match?.[1] !== tab || !Number.isSafeInteger(Number(match[2]))))
    throw new ApiError("VALIDATION", "Страница заказов недоступна");
  const before = match ? Number(match[2]) : null;
  if (
    before !== null &&
    !storage.sql
      .exec(`SELECT number FROM orders WHERE customer=? AND number=? AND ${scope[tab]}`, customer, before)
      .toArray().length
  )
    throw new ApiError("VALIDATION", "Страница заказов недоступна");
  const rows = storage.sql
    .exec<SummaryRow>(
      `SELECT ${photos ? `${currentPhotosSql("json_extract(snapshot,'$.lines')")} AS currentPhotos,` : ""}number,created_at,status,json_extract(snapshot,'$.time') AS time,
     json_extract(snapshot,'$.totalMinor') AS total,json_extract(snapshot,'$.currency') AS currency,
     json_extract(snapshot,'$.lines') AS lines,json_extract(snapshot,'$.receiving.mode') AS method FROM orders WHERE customer=? AND ${scope[tab]} ${before === null ? "" : "AND number < ?"}
     ORDER BY number DESC LIMIT 21`,
      customer,
      ...(before === null ? [] : [before]),
    )
    .toArray();
  const thumbnails = rows
    .slice(0, 20)
    .flatMap((row) =>
      row.lines
        ? (JSON.parse(row.lines) as import("../../../src/shared/contracts/checkout").OrderSnapshot["lines"]).slice(0, 3)
        : [],
    );
  const currentPhotos = photos
    ? currentProductPhotos(
        photos,
        thumbnails,
        JSON.stringify(rows.slice(0, 20).flatMap((row) => JSON.parse(row.currentPhotos ?? "[]"))),
      )
    : thumbnails;
  let photoIndex = 0;
  const orders: OrderSummary[] = rows.slice(0, 20).map((row) => {
    const lines = row.lines
      ? (JSON.parse(row.lines) as import("../../../src/shared/contracts/checkout").OrderSnapshot["lines"])
      : undefined;
    return {
      number: row.number,
      createdAt: row.created_at,
      stage: row.status,
      time: toTime(row.time),
      totalMinor: row.total,
      currency: row.currency,
      ...(lines && {
        images: lines.slice(0, 3).map(() => currentPhotos[photoIndex++].image ?? null),
        lineCount: lines.length,
      }),
      ...(row.method && { method: row.method }),
    };
  });
  return { orders, ...(rows.length > 20 ? { cursor: `${tab}.${orders[19].number}` } : {}) };
}

export function hasBuyerOrders(storage: DurableObjectStorage, subject: string) {
  return storage.sql.exec("SELECT 1 FROM orders WHERE customer=? LIMIT 1", subject).toArray().length > 0;
}
