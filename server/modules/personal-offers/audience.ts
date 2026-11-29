import { ApiError } from "../../../src/shared/errors";
import type { ShopEnv } from "../../shop/env";
import { customerList } from "../customers/list";

export function audience(env: ShopEnv["Bindings"], params: (key: string) => string | undefined) {
  if (!env.features.promotions) throw new ApiError("FEATURE_DISABLED", "Акции выключены");
  const cursor = params("cursor");
  let internalCursor: string | undefined;
  if (cursor) {
    try {
      const parsed: unknown = JSON.parse(cursor);
      if (!parsed || typeof parsed !== "object" || !("id" in parsed) || typeof parsed.id !== "string")
        throw new Error();
      const row = env.storage.sql
        .exec<{ last: number }>(
          "SELECT MAX(o.created_at) AS last FROM customer_refs r JOIN orders o ON o.customer=r.subject WHERE r.id=?",
          parsed.id,
        )
        .toArray()[0];
      if (!row || !Number.isSafeInteger(row.last)) throw new Error();
      internalCursor = JSON.stringify({ ...parsed, last: row.last });
    } catch {
      throw new ApiError("VERSION_CONFLICT", "Список обновился");
    }
  }
  const result = customerList(env, (key) => (key === "cursor" ? internalCursor : params(key)), true);
  let nextCursor: string | null = null;
  if (result.nextCursor) {
    const { last: _last, ...safeCursor } = JSON.parse(result.nextCursor);
    nextCursor = JSON.stringify(safeCursor);
  }
  return {
    ...result,
    nextCursor,
    items: result.items.map(({ id, displayName, phone, telegramUsername, confirmed, revision }) => ({
      id,
      displayName,
      phone,
      telegramUsername,
      confirmed,
      revision,
    })),
  };
}
