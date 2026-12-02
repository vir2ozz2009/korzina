import type { OrderStage } from "../../../src/shared/contracts/buyer-order";
import type { FavoriteParticipation, FavoriteProductTerms } from "../../../src/shared/contracts/favorite-product";
import { subtractMinor } from "../../../src/shared/money";
import type { OrderRow } from "../checkout/buyer-orders";
import type { OrderFinance } from "../checkout/order-refund";
import type { ReservedOrder } from "../checkout/order-reservation";
import { orderRevenue } from "../seller-sales/revenue";
import { participationWindow } from "./calendar";

export function favoriteParticipation(
  storage: DurableObjectStorage,
  subject: string,
  threshold: FavoriteProductTerms["threshold"],
  timeZone: string,
  now: number,
): FavoriteParticipation | null {
  if (!threshold) return null;
  const window = participationWindow(now, timeZone, threshold.windowDays);
  const { countedMinor, uncertainMinor } = storage.sql
    .exec<{ countedMinor: number; uncertainMinor: number }>(
      `WITH legacy AS (
        SELECT TOTAL(CASE WHEN qualified_from>=? AND qualified_through<=? THEN amount_minor ELSE 0 END) AS certain,
          TOTAL(CASE WHEN qualified_from>=? AND qualified_through<=? THEN 0 ELSE amount_minor END) AS uncertain
        FROM favorite_product_purchases WHERE customer=? AND qualified_at IS NULL AND amount_minor>0
          AND qualified_from<=? AND qualified_through>=?
      )
      SELECT MIN(9007199254740991,certain+(SELECT TOTAL(amount_minor) FROM favorite_product_purchases
        WHERE customer=? AND qualified_at>=? AND qualified_at<=?)) AS countedMinor,
        MIN(9007199254740991,uncertain) AS uncertainMinor FROM legacy`,
      window.fromAt,
      now,
      window.fromAt,
      now,
      subject,
      now,
      window.fromAt,
      subject,
      window.fromAt,
      now,
    )
    .one();
  const remaining = subtractMinor(threshold.amountMinor, Math.min(threshold.amountMinor, countedMinor));
  return {
    ...threshold,
    ...window,
    countedMinor,
    uncertainMinor,
    missingMinor: remaining && uncertainMinor ? null : remaining,
  };
}

// Called inside the existing order transaction, after terms/refunds/cashback on its snapshot are settled.
export function syncFavoritePurchase(
  storage: DurableObjectStorage,
  row: Pick<OrderRow, "number" | "customer" | "status">,
  snapshot: ReservedOrder,
  finance: OrderFinance,
  stage: OrderStage,
  now: number,
) {
  if (stage === "completed") {
    const { fulfillment } = snapshot;
    const unresolvedDelivery =
      fulfillment.mode === "delivery" &&
      fulfillment.payee === "shop" &&
      fulfillment.tariff === "after_order" &&
      !finance.deliveryAssigned;
    // itemsMinor and the line totals are already net of discounts and actually spent points.
    const { revenueMinor, deliveryMinor } = orderRevenue(snapshot, finance.salesRefund);
    if (!unresolvedDelivery && subtractMinor(finance.paidMinor, finance.returnedMinor) >= revenueMinor) {
      storage.sql.exec(
        `INSERT INTO favorite_product_purchases(number,customer,qualified_at,amount_minor) VALUES(?,?,?,?)
         ON CONFLICT(number) DO UPDATE SET amount_minor=excluded.amount_minor,
           qualified_at=CASE WHEN qualified_from IS NULL THEN COALESCE(qualified_at,excluded.qualified_at) END,
           qualified_through=CASE WHEN qualified_from IS NOT NULL THEN COALESCE(qualified_through,excluded.qualified_at) END
         WHERE amount_minor IS NOT excluded.amount_minor OR (qualified_at IS NULL AND qualified_through IS NULL)`,
        row.number,
        row.customer,
        now,
        subtractMinor(revenueMinor, deliveryMinor),
      );
      return;
    }
  }
  if (row.status === "completed")
    storage.sql.exec(
      "UPDATE favorite_product_purchases SET amount_minor=0 WHERE number=? AND amount_minor<>0",
      row.number,
    );
}
