import { z } from "zod";
import type { OrderStage } from "../../../src/shared/contracts/buyer-order";
import type {
  SellerOrderPage,
  SellerOrderSummary,
  SellerOrdersQuery,
} from "../../../src/shared/contracts/seller-order";
import { ApiError } from "../../../src/shared/errors";

import { daySelection, focusSelection, localTimestamp } from "./workday-selection";

const cursorInput = z.tuple([z.int(), z.string(), z.int(), z.string(), z.int()]);
const stageOrder =
  "CASE stage WHEN 'placed' THEN 0 WHEN 'accepted' THEN 1 WHEN 'ready' THEN 2 WHEN 'handed' THEN 3 ELSE 4 END";
const normalizedPhone = "replace(replace(replace(replace(replace(phone,'+',''),' ',''),'-',''),'(',''),')','')";
const active = "'placed','accepted','ready','handed'";
const closed = "'completed','cancelled'";

function searchFilter(search: string) {
  if (!search) return { where: "", values: [] };
  const number = /^(?:№\s*)?(\d+)$/u.exec(search)?.[1];
  const phone = `instr(${normalizedPhone},?) > 0`;
  if (number) {
    if (number.length <= 3) return { where: "number=?", values: [number] };
    return { where: `(number=? OR ${phone})`, values: [number, number] };
  }
  const name = "instr(name_key,?) > 0";
  const digits = search.startsWith("№") ? "" : search.replace(/\D/gu, "");
  return digits ? { where: `(${name} OR ${phone})`, values: [search, digits] } : { where: name, values: [search] };
}

export function orderListRevision(storage: DurableObjectStorage) {
  return storage.sql
    .exec<{ rev: number }>("SELECT CAST(value AS INTEGER) AS rev FROM settings WHERE key='seller_orders_revision'")
    .one().rev;
}

export function sellerOrders(
  storage: DurableObjectStorage,
  input: SellerOrdersQuery,
  timeZone: string,
  money: boolean,
  limit = 20,
) {
  const rev = orderListRevision(storage);
  const cachedMoney = input.cachedMoney !== "0";
  const completionPeriod = input.completedFrom && input.completedTo;
  if (!completionPeriod && input.rev === rev && cachedMoney === money && !input.cursor && input.focus !== "overdue")
    return { rev, timeZone, unchanged: true as const };
  const search = input.search?.toLocaleLowerCase("ru") ?? "";
  const method = input.method ?? "";
  const completed = !!completionPeriod || input.tab === "completed";
  const debt = completed && input.debt === "1";
  const cutoff = localTimestamp(Date.now(), timeZone);
  const focus = input.focus && focusSelection(input.focus, cutoff);
  const scopedDay = input.day && daySelection(input.day, timeZone);
  const fingerprint = JSON.stringify([
    input.tab,
    method,
    debt,
    search,
    input.day,
    input.focus,
    input.completedFrom,
    input.completedTo,
    input.focus === "overdue" ? cutoff : null,
    money,
    input.regular,
    ...(completed ? [] : ["receiving-v2"]),
  ]);
  const match = searchFilter(search);
  const query = [
    ...(completionPeriod
      ? ["stage='completed' AND number IN (SELECT number FROM sales_orders WHERE day BETWEEN ? AND ?)"]
      : focus || scopedDay
        ? []
        : [`stage IN (${completed ? closed : active})`]),
    ...(scopedDay ? [scopedDay.where] : []),
    ...(focus ? [focus.where] : []),
    ...(method ? ["method=?"] : []),
    ...(input.regular ? ["regular=1"] : []),
    ...(debt ? ["debt_minor>0"] : []),
    ...(match.where ? [match.where] : []),
  ].join(" AND ");
  const filters = [
    ...(input.completedFrom && input.completedTo ? [input.completedFrom, input.completedTo] : []),
    ...(scopedDay ? scopedDay.values : []),
    ...(focus ? focus.values : []),
    ...(method ? [method] : []),
    ...match.values,
  ];
  let after: [number, string, number] | undefined;
  if (input.cursor) {
    const parsed = cursorInput.safeParse(JSON.parse(readCursor(input.cursor)));
    if (!parsed.success || parsed.data[0] !== rev || parsed.data[1] !== fingerprint)
      throw new ApiError("VALIDATION", "Список изменился. Откройте первую страницу.");
    after = [parsed.data[2], parsed.data[3], parsed.data[4]];
  }
  const counts = storage.sql
    .exec<{ stage: OrderStage; total: number; matching: number }>(
      `SELECT stage,COUNT(*) AS total,SUM(CASE WHEN ${query} THEN 1 ELSE 0 END) AS matching
      FROM seller_order_index ${input.regular ? "WHERE regular=1" : ""} GROUP BY stage`,
      ...filters,
    )
    .toArray();
  const completion = "(SELECT completed_at FROM sales_orders WHERE number=seller_order_index.number)";
  const day = completionPeriod
    ? `CAST(${completion} AS TEXT)`
    : completed
      ? "receiving_at"
      : "CASE WHEN receiving_at='' THEN '9999' ELSE receiving_at END";
  const order = completed ? "section,sort_at DESC,sort_number DESC" : "section,sort_at,sort_number";
  const amounts = money
    ? "currency,total_minor AS totalMinor,debt_minor AS debtMinor,refund_minor AS refundMinor,"
    : "";
  type Row = Omit<SellerOrderSummary, "regular"> & { regular: number } & {
    section: number;
    sort_at: string;
    sort_number: number;
  };
  const rows = storage.sql
    .exec<Row>(
      `WITH selection AS (
      SELECT number,stage,revision,method,regular,receiving_at AS receivingAt,created_at AS createdAt,name,
        ${completionPeriod ? `${completion} AS completedAt,` : ""}${amounts}payment_status AS paymentStatus,packed,lines,
        ${completed ? stageOrder : "0"} AS section,${day} AS sort_at,number AS sort_number
      FROM seller_order_index WHERE ${query}
    ), page AS (SELECT * FROM selection
    ${after ? `WHERE (section,sort_at,sort_number) ${completed ? "<" : ">"} (?,?,?)` : ""}
    ORDER BY ${order} LIMIT ${limit + 1}) SELECT page.*,
        CASE WHEN stage IN ('placed','accepted','ready','handed') THEN
          (SELECT CASE WHEN json_extract(fulfillment_state,'$.composition.by')='buyer'
           THEN json_extract(fulfillment_state,'$.composition.createdAt') END FROM orders WHERE orders.number=page.number)
        END AS buyerChangedAt
      FROM page ORDER BY ${order}`,
      ...filters,
      ...(after ?? []),
    )
    .toArray();
  const orders = rows
    .slice(0, limit)
    .map(({ section: _, sort_at: _date, sort_number: _number, ...row }) => ({ ...row, regular: !!row.regular }));
  const last = rows[limit - 1];
  const cursor =
    rows.length > limit && last
      ? encodeURIComponent(JSON.stringify([rev, fingerprint, last.section, last.sort_at, last.sort_number]))
      : undefined;
  return {
    rev,
    money,
    timeZone,
    orders,
    active: counts
      .filter(({ stage }) => stage !== "completed" && stage !== "cancelled")
      .reduce((sum, row) => sum + row.total, 0),
    newlyPlaced: counts.find(({ stage }) => stage === "placed")?.total ?? 0,
    counts: Object.fromEntries(counts.map(({ stage, matching }) => [stage, matching])),
    cursor,
  } satisfies SellerOrderPage;
}

function readCursor(cursor: string) {
  try {
    const decoded = decodeURIComponent(cursor);
    JSON.parse(decoded);
    return decoded;
  } catch {
    throw new ApiError("VALIDATION", "Список изменился. Откройте первую страницу.");
  }
}
