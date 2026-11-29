import { z } from "zod";
import { ApiError } from "../../../src/shared/errors";

const cursorSchema = z.object({
  rev: z.string(),
  id: z.string(),
  filter: z.string(),
  last: z.number(),
  number: z.number(),
});
const filters = {
  all: "1=1",
  active: "o.status IN ('placed','accepted','ready','handed')",
  completed: "o.status='completed'",
  cancelled: "o.status='cancelled'",
} as const;

export function customerOrders(
  storage: DurableObjectStorage,
  id: string,
  filter: string,
  cursor: string | undefined,
  money: boolean,
) {
  if (!Object.hasOwn(filters, filter)) throw new ApiError("VALIDATION", "Неизвестный фильтр");
  const subject = storage.sql
    .exec<{ subject: string }>(
      "SELECT subject FROM customer_refs WHERE id=? AND EXISTS(SELECT 1 FROM orders WHERE customer=customer_refs.subject)",
      id,
    )
    .toArray()[0]?.subject;
  if (!subject) throw new ApiError("NOT_FOUND", "Покупатель не найден");
  const revision = storage.sql
    .exec<{ rev: string }>("SELECT value AS rev FROM settings WHERE key='seller_orders_revision'")
    .one().rev;
  let after: z.infer<typeof cursorSchema> | undefined;
  if (cursor) {
    try {
      after = cursorSchema.parse(JSON.parse(cursor));
      if (after.rev !== revision || after.id !== id || after.filter !== filter) throw new Error();
    } catch {
      throw new ApiError("VERSION_CONFLICT", "Список обновился");
    }
  }
  const condition = filters[filter as keyof typeof filters];
  const amounts = money ? ",i.currency,i.total_minor AS totalMinor" : "";
  const rows = storage.sql
    .exec<{ number: number; createdAt: number; stage: string }>(
      `SELECT o.number,o.created_at AS createdAt,o.status AS stage${amounts} FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=? AND ${condition} AND (? IS NULL OR o.created_at<? OR (o.created_at=? AND o.number<?)) ORDER BY o.created_at DESC,o.number DESC LIMIT 11`,
      subject,
      after?.last ?? null,
      after?.last ?? null,
      after?.last ?? null,
      after?.number ?? null,
    )
    .toArray();
  const last = rows[9];
  return {
    items: rows.slice(0, 10),
    nextCursor:
      rows.length > 10 && last
        ? JSON.stringify({ rev: revision, id, filter, last: last.createdAt, number: last.number })
        : null,
    revision,
    asOf: new Date().toISOString(),
  };
}
