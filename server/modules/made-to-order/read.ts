import type {
  ApplicationEvent,
  ApplicationHistory,
  ApplicationOffer,
} from "../../../src/shared/contracts/made-to-order";
import { ApiError } from "../../../src/shared/errors";
import type { ShopEnv } from "../../shop/env";
import { currentProductPhotos } from "../catalog/current-photos";
import type { ChatActor } from "../order-chat/access";
import {
  type ApplicationRow,
  application,
  applicationAvailable,
  applicationColumns,
  applicationSummary,
} from "./access";

export function applicationHistory(
  env: ShopEnv["Bindings"],
  actor: ChatActor,
  id: string,
  before?: number,
): ApplicationHistory {
  const row = application(env.storage, actor, id);
  const entries = env.storage.sql
    .exec<{
      id: number;
      createdAt: number;
      side: ApplicationEvent["side"];
      kind: ApplicationEvent["kind"];
      details: string;
    }>(
      `SELECT id,created_at AS createdAt,side,kind,details FROM application_events
     WHERE application_id=? ${before ? "AND id<?" : ""} ORDER BY id DESC LIMIT 51`,
      id,
      ...(before ? [before] : []),
    )
    .toArray();
  const current = entries.slice(0, 50).reverse();
  const inCart =
    !!row.offerId &&
    !!env.storage.sql
      .exec(
        "SELECT 1 FROM carts c,json_each(c.lines) j WHERE c.customer=? AND json_extract(j.value,'$.variantId')=?",
        row.customer,
        `offer:${row.offerId}`,
      )
      .toArray().length;
  return {
    ...currentProductPhotos(env, [applicationSummary(row, actor.side)])[0],
    initialText: row.initialText,
    ...(row.offerId && {
      currentOffer: env.storage.sql
        .exec<ApplicationOffer>(
          "SELECT id,amount_minor AS amountMinor,description,created_at AS createdAt FROM application_offers WHERE id=?",
          row.offerId,
        )
        .toArray()[0],
    }),
    currency: row.currency,
    available: applicationAvailable(env.storage, row.productId, env.features.madeToOrder),
    inCart,
    otherSeen: actor.side === "buyer" ? row.sellerSeen : row.buyerSeen,
    entries: current.map(({ details, ...entry }) => ({ ...entry, ...JSON.parse(details) })),
    ...(entries.length > 50 && { cursor: current[0]?.id }),
  };
}
export function applications(
  storage: DurableObjectStorage,
  actor: ChatActor,
  cursor?: string,
  product?: string,
  waiting = false,
  onlyOpen = false,
) {
  let after: { at: number; id: string } | undefined;
  if (cursor) {
    try {
      after = JSON.parse(atob(cursor));
    } catch {
      throw new ApiError("VALIDATION", "Некорректная страница");
    }
    if (!after || !Number.isSafeInteger(after.at) || typeof after.id !== "string")
      throw new ApiError("VALIDATION", "Некорректная страница");
  }
  const where = `${onlyOpen ? "open=1 AND " : ""}${actor.side === "buyer" ? "customer=?" : "1"}${product ? " AND product_id=? AND open=1" : ""}${waiting ? " AND last_side<>? AND last_side<>'system'" : ""}`;
  const params = [
    ...(actor.side === "buyer" ? [actor.id] : []),
    ...(product ? [product] : []),
    ...(waiting ? [actor.side] : []),
  ];
  const rows = storage.sql
    .exec<ApplicationRow>(
      `SELECT ${applicationColumns} FROM applications WHERE ${where} ${after ? "AND (last_at,id)<(?,?)" : ""}
     ORDER BY last_at DESC,id DESC LIMIT 51`,
      ...params,
      ...(after ? [after.at, after.id] : []),
    )
    .toArray();
  const counts = storage.sql
    .exec<{ unread: number; count: number }>(
      `SELECT coalesce(sum(${actor.side}_unread),0) AS unread,count(*) AS count FROM applications WHERE ${where}`,
      ...params,
    )
    .one();
  const last = rows[49];
  return {
    items: rows.slice(0, 50).map((row) => applicationSummary(row, actor.side)),
    ...counts,
    ...(rows.length > 50 && last && { cursor: btoa(JSON.stringify({ at: last.lastAt, id: last.id })) }),
  };
}
export function readApplicationThrough(storage: DurableObjectStorage, actor: ChatActor, id: string, through: number) {
  application(storage, actor, id);
  if (
    !storage.sql.exec("SELECT 1 FROM application_events WHERE application_id=? AND id=?", id, through).toArray().length
  )
    throw new ApiError("VALIDATION", "Запись переписки недоступна");
  const side = actor.side;
  storage.sql.exec(
    `UPDATE applications SET ${side}_seen=max(${side}_seen,?),${side}_unread=(
     SELECT count(*) FROM application_events WHERE application_id=? AND side<>? AND id>max(applications.${side}_seen,?)) WHERE id=?`,
    through,
    id,
    side,
    through,
    id,
  );
  return { ok: true };
}
