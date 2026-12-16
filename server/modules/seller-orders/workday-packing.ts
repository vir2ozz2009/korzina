import type { SellerPackingList, SellerPackingRow, SellerPastOrder } from "../../../src/shared/contracts/workday";
import { shopDateTime } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import { documentImage } from "../catalog/images";
import { mediaJsonSql } from "../catalog/queries";
import { orderListRevision } from "./list";
import { daySelection } from "./workday-selection";

type Line = {
  number: number;
  customer: string | null;
  window: string | null;
  product: string | null;
  variant: string | null;
  name: string;
  image: string | null;
  unit: string;
  quantity: number;
  day: string;
  method: "delivery" | "pickup";
};
const columns = `i.number,i.name AS customer,json_extract(o.snapshot,'$.time.slotId') AS window,
 li.value->>'productId' AS product,li.value->>'variantId' AS variant,
 li.value->>'image' AS image,li.value->>'name' AS name,li.value->>'unit' AS unit,li.value->>'quantity' AS quantity,
 substr(i.receiving_at,1,10) AS day,json_extract(o.snapshot,'$.receiving.mode') AS method`;
const unpacked = `JOIN json_each(o.snapshot,'$.lines') li ON i.packed<i.lines AND NOT EXISTS (
 SELECT 1 FROM json_each(o.fulfillment_state,'$.packed') p WHERE p.value=COALESCE(li.value->>'lineId',li.value->>'variantId'))`;
const pastWhere =
  "i.stage IN ('placed','accepted','ready','handed') AND i.packed<i.lines AND i.receiving_at<>'' AND i.receiving_at<?";
function addRow(rows: Map<string, SellerPackingRow>, line: Line) {
  if (!line.product || !line.variant) return;
  const key = JSON.stringify([line.product, line.variant]);
  const row: SellerPackingRow = rows.get(key) ?? {
    productId: line.product,
    image: line.image ? JSON.parse(line.image) : null,
    variantId: line.variant,
    name: line.name,
    variant: line.unit,
    quantity: 0,
    orders: [],
  };
  row.quantity += line.quantity;
  const previous = row.orders.find((o) => o.number === line.number);
  if (previous) previous.quantity += line.quantity;
  else
    row.orders.push({
      number: line.number,
      name: line.customer,
      quantity: line.quantity,
      window: line.window ?? undefined,
    });
  rows.set(key, row);
}
export function sellerPacking(
  storage: DurableObjectStorage,
  timeZone: string,
  now: number,
  day?: string,
  cursor?: string,
  media?: { shopId: string; origin: string },
): SellerPackingList {
  const { date: today, time } = shopDateTime(now, timeZone);
  day ??= today;
  const rev = orderListRevision(storage);
  const filter = daySelection(day, timeZone, "i.");
  const lines = storage.sql
    .exec<Line>(
      `SELECT ${columns} FROM seller_order_index i JOIN orders o ON i.number=o.number
    ${unpacked} WHERE i.stage<>'cancelled' AND ${filter.where} ORDER BY window IS NULL,window,i.number,li.key`,
      ...filter.values,
    )
    .toArray();
  const windows = new Map<string, { orders: Set<number>; rows: Map<string, SellerPackingRow> }>();
  const todayOrders = new Set<number>();
  for (const line of lines) {
    if (!line.product || !line.variant) continue;
    const id = line.window ?? "";
    const entry = windows.get(id) ?? { orders: new Set<number>(), rows: new Map<string, SellerPackingRow>() };
    addRow(entry.rows, line);
    entry.orders.add(line.number);
    todayOrders.add(line.number);
    windows.set(id, entry);
  }
  let past: SellerPackingList["past"];
  if (day === today) {
    const scope = JSON.stringify([rev, today, timeZone]);
    let after: [string, number] | undefined;
    if (cursor) {
      try {
        const decoded = JSON.parse(atob(cursor));
        if (
          Array.isArray(decoded) &&
          decoded.length === 3 &&
          decoded[0] === scope &&
          typeof decoded[1] === "string" &&
          Number.isSafeInteger(decoded[2])
        )
          after = [decoded[1], decoded[2]];
      } catch {}
      if (!after) throw new ApiError("VALIDATION", "Список изменился. Обновите сборку");
    }
    const count = storage.sql
      .exec<{ count: number }>(`SELECT COUNT(*) AS count FROM seller_order_index i WHERE ${pastWhere}`, today)
      .one().count;
    const pastLines = storage.sql
      .exec<Line>(
        `WITH page AS (
      SELECT i.number FROM seller_order_index i WHERE ${pastWhere}
      ${after ? "AND (substr(i.receiving_at,1,10),i.number)>(?,?)" : ""}
      ORDER BY substr(i.receiving_at,1,10),i.number LIMIT 51
    ) SELECT ${columns} FROM page JOIN seller_order_index i USING(number) JOIN orders o USING(number)
      ${unpacked} ORDER BY day,i.number,li.key`,
        today,
        ...(after ?? []),
      )
      .toArray();
    const byOrder = new Map<number, { order: SellerPastOrder; rows: Map<string, SellerPackingRow> }>();
    for (const line of pastLines) {
      const entry = byOrder.get(line.number) ?? {
        order: {
          number: line.number,
          name: line.customer,
          day: line.day,
          method: line.method,
          window: line.window ?? "",
          rows: [],
        },
        rows: new Map<string, SellerPackingRow>(),
      };
      addRow(entry.rows, line);
      byOrder.set(line.number, entry);
    }
    const orders = [...byOrder.values()].map(({ order, rows }) => ({ ...order, rows: [...rows.values()] }));
    const last = orders[49];
    past = {
      count,
      rows: orders.slice(0, 50),
      ...(orders.length > 50 && last && { cursor: btoa(JSON.stringify([scope, last.day, last.number])) }),
    };
  }
  const resultWindows = [...windows.entries()].map(([id, entry]) => ({
    id,
    count: entry.orders.size,
    rows: [...entry.rows.values()],
    passed: !!id && (day < today || (day === today && id.slice(-5) < time)),
  }));
  // Retain chronological order inside each group, with untimed work last.
  resultWindows.sort((a, b) => Number(b.passed) - Number(a.passed) || Number(!a.id) - Number(!b.id));
  const allRows = [...resultWindows.flatMap((w) => w.rows), ...(past?.rows.flatMap((o) => o.rows) ?? [])];
  if (media && allRows.length) {
    const ids = [...new Set(allRows.map((r) => r.variantId))];
    const photos = storage.sql
      .exec<{ id: string; image: string | null }>(
        `SELECT v.id,
      (SELECT ${mediaJsonSql} FROM product_photos pp JOIN media m ON m.id=pp.media_id
       WHERE pp.product_id=v.product_id AND m.ready=1 AND m.status='attached' ORDER BY (pp.media_id=v.photo_id) DESC,pp.position LIMIT 1) AS image
      FROM variants v WHERE v.id IN (SELECT value FROM json_each(?))`,
        JSON.stringify(ids),
      )
      .toArray();
    const images = new Map(photos.map((p) => [p.id, documentImage(p.image, media.shopId, media.origin)]));
    for (const row of allRows)
      row.image = row.variantId.startsWith("offer:") ? row.image : (images.get(row.variantId) ?? null);
  }
  return {
    rev,
    day,
    today,
    timeZone,
    hasTimes: lines.some((l) => !!l.window),
    todayOrderCount: day === today ? todayOrders.size : 0,
    windows: resultWindows,
    ...(past && { past }),
  };
}
