import type { OrderStage } from "../../../src/shared/contracts/buyer-order";
import type { ChangeSide } from "../../../src/shared/contracts/order-changes";
import { ApiError } from "../../../src/shared/errors";
import type { Seller } from "../../auth/roles";
import type { ShopEnv } from "../../shop/env";
import { readCustomer } from "../auth/service";
import { chatClosedAtSql, compositionPendingSql } from "./read-state";

export type ChatActor = { side: ChangeSide; id: string; payments?: boolean };
export type ChatOrder = {
  number: number;
  customer: string;
  status: OrderStage;
  writable: number;
  telegram: number;
  compositionId: string | null;
  timeChangeId: string | null;
  timeChangeBy: string | null;
  debt: number | null;
  refund: number | null;
  currency: string;
  closesAt: number | null;
  image: string | null;
  name: string | null;
};

type Shop = ShopEnv["Bindings"];

export async function chatBuyer(env: Shop, request: Request): Promise<ChatActor> {
  const session = await readCustomer(env.db, request, env.shop.id);
  if (session?.kind !== "telegram") throw new ApiError("AUTH_REQUIRED", "Войдите, чтобы открыть переписку");
  return { side: "buyer", id: session.subject };
}

export function chatSeller(seller: Seller): ChatActor {
  if (seller.role !== "owner" && !seller.permissions.includes("chat"))
    throw new ApiError("FORBIDDEN", "Нет доступа к переписке");
  return {
    side: "seller",
    id: seller.accountId,
    payments: seller.role === "owner" || seller.permissions.includes("payments"),
  };
}

export function chatOrder(
  storage: DurableObjectStorage,
  number: number,
  actor: ChatActor,
  now = Date.now(),
): ChatOrder {
  const row = storage.sql
    .exec<ChatOrder>(
      `SELECT o.number,o.customer,o.status,json_extract(o.snapshot,'$.telegramLinked') AS telegram,
      CASE WHEN ${compositionPendingSql} THEN json_extract(o.fulfillment_state,'$.composition.id') END AS compositionId,
      CASE WHEN json_extract(o.fulfillment_state,'$.timeChange.status')='pending'
        AND o.status IN ('placed','accepted','ready') THEN json_extract(o.fulfillment_state,'$.timeChange.id') END AS timeChangeId,
      json_extract(o.fulfillment_state,'$.timeChange.by') AS timeChangeBy,
      json_extract(o.fulfillment_state,'$.debtMinor') AS debt,json_extract(o.fulfillment_state,'$.refundMinor') AS refund,
      json_extract(o.snapshot,'$.currency') AS currency,json_extract(o.snapshot,'$.lines[0].image') AS image,
      json_extract(o.snapshot,'$.customerName') AS name,${chatClosedAtSql} AS closesAt,
      (${chatClosedAtSql} IS NULL OR ${chatClosedAtSql}>?) AS writable
     FROM orders o LEFT JOIN order_chat c ON c.order_number=o.number
     WHERE o.number=? AND (?='seller' OR o.customer=?)`,
      now,
      now,
      number,
      actor.side,
      actor.id,
    )
    .toArray()[0];
  if (!row) throw new ApiError("FORBIDDEN", "Нет доступа к переписке");
  return row;
}
