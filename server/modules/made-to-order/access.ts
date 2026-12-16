import type { ApplicationSummary } from "../../../src/shared/contracts/made-to-order";
import { ApiError } from "../../../src/shared/errors";
import type { ChatActor } from "../order-chat/access";

export type ApplicationRow = Omit<ApplicationSummary, "image" | "open" | "waiting" | "unread"> & {
  initialText: string;
  customer: string;
  image: string | null;
  currency: string;
  open: number;
  lastSide: string;
  buyerSeen: number;
  sellerSeen: number;
  buyerUnread: number;
  sellerUnread: number;
};
export const applicationColumns = `initial_text AS initialText,id,customer,product_id AS productId,name,image,customer_name AS customerName,
 currency,open,revision,last_at AS lastAt,last_side AS lastSide,buyer_seen AS buyerSeen,seller_seen AS sellerSeen,
 buyer_unread AS buyerUnread,seller_unread AS sellerUnread,offer_id AS offerId,current_order AS currentOrder`;
export function application(storage: DurableObjectStorage, actor: ChatActor, id: string) {
  const row = storage.sql
    .exec<ApplicationRow>(
      `SELECT ${applicationColumns} FROM applications WHERE id=? AND (?='seller' OR customer=?)`,
      id,
      actor.side,
      actor.id,
    )
    .toArray()[0];
  if (!row) throw new ApiError("FORBIDDEN", "Нет доступа к переписке");
  return row;
}
export function applicationAvailable(storage: DurableObjectStorage, product: string, enabled: boolean) {
  return (
    enabled &&
    !!storage.sql
      .exec(
        `SELECT 1 FROM products WHERE id=? AND made_to_order=1 AND published=1 AND visible=1 AND sale_pause IS NULL
     AND EXISTS(SELECT 1 FROM variants WHERE product_id=products.id AND visible=1)`,
        product,
      )
      .toArray().length
  );
}
export function requireApplicationOpen(row: ApplicationRow) {
  if (!row.open) throw new ApiError("CHAT_CLOSED", "Заявка закрыта. История доступна для чтения");
}
export function requireApplicationRevision(row: ApplicationRow, revision: number) {
  if (row.revision !== revision) throw new ApiError("VERSION_CONFLICT", "Заявка изменилась. Обновите переписку");
}
export function applicationSummary(row: ApplicationRow, side: ChatActor["side"]): ApplicationSummary {
  return {
    id: row.id,
    productId: row.productId,
    name: row.name,
    image: row.image ? JSON.parse(row.image) : null,
    customerName: row.customerName,
    open: !!row.open,
    revision: row.revision,
    lastAt: row.lastAt,
    unread: side === "buyer" ? row.buyerUnread : row.sellerUnread,
    waiting: row.lastSide !== side && row.lastSide !== "system",
    currentOrder: row.currentOrder,
    offerId: row.offerId,
  };
}
