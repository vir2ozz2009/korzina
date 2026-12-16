import {
  type SellerOrder,
  type SellerOrderSummary,
  type SellerOrdersQuery,
  sellerOrderCommand,
} from "../../shared/contracts/seller-order";
import type { SellerPackingList, SellerPackingRow, SellerWorkday } from "../../shared/contracts/workday";
import { shopDateTime } from "../../shared/datetime";
import { HttpError } from "../../shared/http-error";
import { showcaseUnavailable } from "../../shared/showcase";
import { zone } from "./seed";
import type { Example } from "./storage";

function receivingAt(order: SellerOrder) {
  return order.time ? `${order.time.date}T${order.time.slotId?.split("-")[1] ?? "23:59"}` : "";
}
function focused(order: SellerOrder, focus: SellerOrdersQuery["focus"]) {
  const local = shopDateTime(Date.now(), zone);
  if (focus === "overdue")
    return (
      !["completed", "cancelled"].includes(order.stage) &&
      !!receivingAt(order) &&
      receivingAt(order) < `${local.date}T${local.time}`
    );
  if (focus === "payment")
    return (
      ((order.stage === "ready" && !["confirmed", "pending_review"].includes(order.paymentStatus)) ||
        order.balance.debtMinor > 0) &&
      !order.balance.refundMinor
    );
  if (focus === "receipt") return order.stage !== "cancelled" && order.paymentStatus === "pending_review";
  if (focus === "debt") return order.balance.debtMinor > 0;
  return !focus || order.stage === (focus === "accept" ? "placed" : focus);
}
function orderSummary(order: SellerOrder): SellerOrderSummary {
  return {
    number: order.number,
    stage: order.stage,
    revision: order.revision,
    method: order.receiving.mode,
    receivingAt: receivingAt(order),
    createdAt: order.createdAt,
    name: order.customerName ?? null,
    currency: order.currency,
    totalMinor: order.totalMinor,
    paymentStatus: order.paymentStatus,
    debtMinor: order.balance.debtMinor,
    refundMinor: order.balance.refundMinor,
    packed: order.packed.length,
    lines: order.lines.length,
    ...(order.stage === "completed" && { completedAt: order.createdAt }),
  };
}
export function orderList(value: Example, query: SellerOrdersQuery) {
  const active = value.orders.filter((o) => o.stage !== "completed" && o.stage !== "cancelled");
  const orders = value.orders.filter((o) => {
    const completed = o.stage === "completed" || o.stage === "cancelled";
    const summary = orderSummary(o);
    return (
      (query.focus || query.day || (query.tab === "completed" ? completed : !completed)) &&
      (!query.method || query.method === o.receiving.mode) &&
      (!query.day || query.day === o.time?.date) &&
      (!query.completedFrom || summary.receivingAt.slice(0, 10) >= query.completedFrom) &&
      (!query.completedTo || summary.receivingAt.slice(0, 10) <= query.completedTo) &&
      focused(o, query.focus) &&
      !query.regular &&
      (!query.debt || o.balance.debtMinor > 0) &&
      (!query.search ||
        `${o.number} ${o.customerName}`
          .toLocaleLowerCase()
          .includes(query.search.replace(/^№/u, "").toLocaleLowerCase()))
    );
  });
  return {
    rev: value.orders.reduce((n, o) => n + o.revision, 0),
    money: true,
    timeZone: zone,
    orders: orders.map(orderSummary),
    active: active.length,
    newlyPlaced: active.filter((o) => o.stage === "placed").length,
    counts: Object.fromEntries(
      ["placed", "accepted", "ready", "handed"].map((s) => [s, active.filter((o) => o.stage === s).length]),
    ),
  };
}
export function workday(value: Example): SellerWorkday {
  const today = shopDateTime(Date.now(), zone).date;
  const orders = value.orders.filter((o) => o.time?.date === today);
  const refunds = value.orders.filter((o) => o.balance.refundMinor > 0);
  return {
    rev: value.orders.reduce((n, o) => n + o.revision, 0),
    version: JSON.stringify(value.orders.map((o) => o.revision)),
    stockNotes: value.products
      .filter((p) => !p.madeToOrder && p.variants.some((v) => v.stock === 0))
      .map((p) => ({
        id: p.id,
        productId: p.id,
        name: p.name,
        unit: p.variants[0].name,
        waitingCount: p.waitingCount ?? 0,
        image: p.photos[0]?.image ?? null,
      })),
    day: today,
    timeZone: zone,
    count: orders.length,
    currency: "RUB",
    totalMinor: orders.filter((o) => o.stage !== "cancelled").reduce((n, o) => n + o.totalMinor, 0),
    debtMinor: value.orders.reduce((n, o) => n + o.balance.debtMinor, 0),
    refund: {
      count: refunds.length,
      totalMinor: refunds.reduce((n, o) => n + o.balance.refundMinor, 0),
      detailsReadyCount: 0,
      detailsNeededCount: refunds.filter((o) => o.payment !== "cash").length,
      cashCount: refunds.filter((o) => o.payment === "cash").length,
    },
    stages: {
      placed: orders.filter((o) => o.stage === "placed").length,
      accepted: orders.filter((o) => o.stage === "accepted").length,
      ready: orders.filter((o) => o.stage === "ready").length,
      handed: orders.filter((o) => o.stage === "handed").length,
    },
    actions: {
      accept: orders.filter((o) => o.stage === "placed").length,
      payment: value.orders.filter((o) => focused(o, "payment")).length,
      receipt: value.orders.filter((o) => focused(o, "receipt")).length,
      overdue: value.orders.filter((o) => focused(o, "overdue")).length,
    },
  };
}
export function packing(value: Example, day?: string): SellerPackingList {
  const today = shopDateTime(Date.now(), zone).date;
  const orders = value.orders.filter(
    (o) => ["placed", "accepted"].includes(o.stage) && o.time?.date === (day ?? today),
  );
  const rowsFor = (group: SellerOrder[]) => {
    const rows = new Map<string, SellerPackingRow>();
    for (const o of group)
      for (const l of o.lines) {
        if (o.packed.includes(l.lineId ?? l.variantId)) continue;
        const row = rows.get(l.variantId) ?? {
          image: l.image,
          productId: l.productId,
          variantId: l.variantId,
          name: l.name,
          variant: l.unit ?? "",
          quantity: 0,
          orders: [],
        };
        row.quantity += l.quantity;
        row.orders.push({ number: o.number, name: o.customerName ?? null, quantity: l.quantity });
        rows.set(l.variantId, row);
      }
    return [...rows.values()];
  };
  const local = shopDateTime(Date.now(), zone);
  const windows = [...new Set(orders.map((o) => o.time?.slotId ?? ""))].sort();
  const past = value.orders.filter((o) => ["placed", "accepted"].includes(o.stage) && o.time && o.time.date < today);
  return {
    rev: value.orders.reduce((n, o) => n + o.revision, 0),
    day: day ?? today,
    today,
    hasTimes: windows.some(Boolean),
    timeZone: zone,
    todayOrderCount: orders.length,
    past: {
      count: past.length,
      rows: past.map((o) => ({
        number: o.number,
        name: o.customerName ?? null,
        day: o.time?.date ?? "",
        method: o.receiving.mode,
        window: o.time?.slotId ?? "",
        rows: rowsFor([o]),
      })),
    },
    windows: windows.map((id) => {
      const group = orders.filter((o) => (o.time?.slotId ?? "") === id);
      return {
        id,
        passed: `${day ?? today}T${id.split("-")[1] ?? "23:59"}` < `${local.date}T${local.time}`,
        count: group.length,
        rows: rowsFor(group),
      };
    }),
  };
}
export function transition(order: SellerOrder, input: unknown) {
  const parsed = sellerOrderCommand.safeParse(input);
  if (!parsed.success) throw new HttpError(400, "Проверьте поля", "VALIDATION");
  const command = parsed.data;
  if (!["accept", "setLinePacked", "setAllPacked", "markReady"].includes(command.action))
    throw new HttpError(400, showcaseUnavailable, "VALIDATION");
  if (command.action === "accept") {
    if (order.stage !== "placed") throw new HttpError(400, "Заказ уже принят", "VALIDATION");
    order.stage = "accepted";
  } else {
    if (order.stage !== "accepted") throw new HttpError(400, "Сначала примите заказ", "VALIDATION");
    if (command.action === "setAllPacked")
      order.packed = command.packed ? order.lines.map((l) => l.lineId ?? l.variantId) : [];
    if (command.action === "setLinePacked") {
      if (!order.lines.some((l) => (l.lineId ?? l.variantId) === command.line))
        throw new HttpError(400, showcaseUnavailable, "VALIDATION");
      order.packed = order.packed.filter((id) => id !== command.line);
      if (command.packed) order.packed.push(command.line);
    }
    if (command.action === "markReady") {
      if (order.packed.length < order.lines.length && !command.confirmIncomplete)
        throw new HttpError(400, "Отметьте собранные товары", "VALIDATION");
      order.stage = "ready";
      order.readyForPickup = order.receiving.mode === "pickup";
    }
  }
  order.revision += 1;
  order.events.push({
    id: order.events.length + 1,
    actor: "Продавец",
    event: `order.${command.action}`,
    createdAt: Date.now(),
    reason: null,
    details: null,
  });
  return order;
}
