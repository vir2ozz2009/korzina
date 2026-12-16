import type { OrderSnapshot } from "../../../src/shared/contracts/checkout";
import { ApiError } from "../../../src/shared/errors";
import { applicationEvent } from "./events";

export function validateApplicationQuote(
  storage: DurableObjectStorage,
  customer: string,
  order: Pick<OrderSnapshot, "lines">,
  enabled: boolean,
) {
  const offers = order.lines.flatMap((line) => (line.offer ? [line.offer.offerId] : []));
  if (!offers.length) return;
  if (!enabled) throw new ApiError("QUOTE_CHANGED", "Товар недоступен для заказа");
  const { count } = storage.sql
    .exec<{ count: number }>(
      `SELECT count(*) AS count FROM json_each(?) j
  JOIN application_offers q ON q.id=j.value AND q.used_order IS NULL
  JOIN applications a ON a.id=q.application_id AND a.customer=? AND a.open=1 AND a.offer_id=q.id
  JOIN products p ON p.id=a.product_id AND p.visible=1 AND p.published=1 AND p.made_to_order=1 AND p.sale_pause IS NULL AND p.has_catalog_offer=1`,
      JSON.stringify(offers),
      customer,
    )
    .one();
  if (count !== offers.length) throw new ApiError("QUOTE_CHANGED", "Предложение изменилось. Откройте чат");
}

// Runs inside checkout's transaction; the offer is never bought through a catalogue SKU.
export function consumeApplicationOffers(
  storage: DurableObjectStorage,
  customer: string,
  order: OrderSnapshot,
  number: number,
) {
  for (const line of order.lines) {
    if (!line.offer) continue;
    if (line.quantity !== 1 || line.variantId !== `offer:${line.offer.offerId}`)
      throw new ApiError("QUOTE_CHANGED", "Проверьте предложение");
    const result = storage.sql.exec(
      `UPDATE application_offers SET used_order=? WHERE id=? AND used_order IS NULL
      AND EXISTS(SELECT 1 FROM applications a WHERE a.id=application_offers.application_id AND a.id=? AND a.customer=? AND a.open=1 AND a.offer_id=application_offers.id)`,
      number,
      line.offer.offerId,
      line.offer.applicationId,
      customer,
    );
    if (!result.rowsWritten) throw new ApiError("QUOTE_CHANGED", "Предложение изменилось. Откройте чат");
    storage.sql.exec(
      "UPDATE applications SET open=0,current_order=?,offer_id=NULL WHERE id=?",
      number,
      line.offer.applicationId,
    );
    applicationEvent(storage, line.offer.applicationId, { id: customer, side: "system" }, "ordered", { order: number });
  }
}
