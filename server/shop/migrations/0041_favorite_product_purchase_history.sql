ALTER TABLE `favorite_product_purchases` ADD `qualified_from` integer;--> statement-breakpoint
ALTER TABLE `favorite_product_purchases` ADD `qualified_through` integer;--> statement-breakpoint
CREATE INDEX `favorite_product_purchase_uncertain` ON `favorite_product_purchases` (`customer`,`qualified_through`,`qualified_from`,`amount_minor`) WHERE "favorite_product_purchases"."qualified_at" IS NULL AND "favorite_product_purchases"."amount_minor">0;
--> statement-breakpoint
-- Correct the 0040 projection in place. The ledgers and order snapshots remain unchanged.
WITH completion_intervals AS (
  SELECT e.order_number AS number,e.id,e.created_at AS started,
    (SELECT MIN(stop.id) FROM buyer_order_events stop WHERE stop.order_number=e.order_number
      AND stop.id>e.id AND stop.event IN ('order.rollback','order.cancel','order.cancelled')) AS stopped
  FROM buyer_order_events e
  WHERE e.event IN ('order.complete','order.markPickedUp') AND json_extract(e.details,'$.to')='completed'
), order_history AS (
  SELECT number,MIN(id) AS first_completion_id,MIN(started) AS first_completion_at
  FROM completion_intervals GROUP BY number
), fee_assignments AS (
  SELECT order_number AS number,MAX(id) AS last,MIN(created_at) AS first_at,COUNT(*) AS count
  FROM buyer_order_events WHERE event='order.setDeliveryFee' GROUP BY order_number
), composition_changes AS (
  SELECT e.order_number AS number,e.id,e.created_at AS at,SUM(json_extract(line.value,'$.deltaMinor')) AS delta
  FROM buyer_order_events e,json_each(e.details,'$.lines') line
  WHERE e.event LIKE 'composition.%'
    AND json_extract(line.value,'$.status') IN ('applied','accepted','declined','expired')
  GROUP BY e.order_number,e.id
), facts AS (
  SELECT o.number,o.customer,o.status,o.created_at,
    json_extract(o.snapshot,'$.totalMinor') AS total_minor,
    MIN(json_extract(o.snapshot,'$.itemsMinor'),COALESCE(
      (SELECT SUM(json_extract(line.value,'$.totalMinor')) FROM json_each(o.snapshot,'$.lines') line),
       json_extract(o.snapshot,'$.itemsMinor'))) AS items_minor,
    COALESCE(json_extract(o.fulfillment_state,'$.finance.paidMinor'),
      CASE WHEN o.payment_status='confirmed' THEN json_extract(o.snapshot,'$.totalMinor') ELSE 0 END)
      - COALESCE(json_extract(o.fulfillment_state,'$.finance.returnedMinor'),0) AS net_paid,
    COALESCE(json_extract(o.fulfillment_state,'$.finance.salesRefund.itemsMinor'),0)
      + COALESCE((SELECT SUM(value) FROM json_each(o.fulfillment_state,'$.finance.salesRefund.variants')),0) AS items_refunded,
    COALESCE(json_extract(o.fulfillment_state,'$.finance.salesRefund.deliveryMinor'),0) AS delivery_refunded,
    COALESCE(json_extract(o.snapshot,'$.fulfillment.tariff')='after_order'
      AND json_extract(o.snapshot,'$.fulfillment.payee')='shop',0) AS needs_fee,
    COALESCE(json_extract(o.fulfillment_state,'$.finance.deliveryAssigned'),0) AS fee_assigned,
    h.first_completion_id,h.first_completion_at,
    f.last AS last_fee_id,f.count AS fee_count,f.first_at AS first_fee_at,
    EXISTS (SELECT 1 FROM composition_changes c WHERE c.number=o.number AND c.id>h.first_completion_id
      AND (c.delta IS NULL OR EXISTS (
        SELECT 1 FROM promo_uses u JOIN promo_offers promo ON promo.id=u.offer_id
        WHERE u.order_number=o.number AND json_type(promo.terms,'$.group')='object'
      ) OR EXISTS (
        SELECT 1 FROM json_each(o.snapshot,'$.adjustments') adjustment,
          json_each(adjustment.value,'$.allocations') allocation
        WHERE json_type(allocation.value,'$.units')='array'
      ))) AS uncertain_composition
  FROM orders o LEFT JOIN order_history h USING(number) LEFT JOIN fee_assignments f USING(number)
  WHERE o.status='completed' OR h.number IS NOT NULL
), observed AS (
  SELECT f.*,
    status='completed' AND (NOT needs_fee OR fee_assigned)
      AND net_paid>=MAX(0,total_minor-items_refunded-delivery_refunded) AS qualifies_now,
    uncertain_composition OR (needs_fee AND (NOT fee_assigned OR last_fee_id IS NULL
      OR (fee_count>1 AND last_fee_id>first_completion_id))) AS uncertain_invoice
  FROM facts f
), payment_changes AS (
  SELECT m.number,m.id,m.occurred_at AS at,COALESCE(
    (SELECT json_extract(c.details,'$.previous.amountMinor') FROM buyer_order_events c
      WHERE c.order_number=m.number AND c.event='order.correctPayment' AND c.id>m.id
        AND c.id<COALESCE((SELECT MIN(n.id) FROM seller_money_operations n
          WHERE n.number=m.number AND n.kind='received' AND n.id>m.id),9223372036854775807)
      ORDER BY c.id LIMIT 1), m.amount_minor) AS delta,0 AS sale_refund
  FROM seller_money_operations m JOIN observed o USING(number)
  WHERE m.kind='received'
  UNION ALL
  SELECT c.order_number,c.id,c.created_at,
    json_extract(c.details,'$.current.amountMinor')-json_extract(c.details,'$.previous.amountMinor'),0
  FROM buyer_order_events c JOIN observed o ON o.number=c.order_number
  WHERE c.event='order.correctPayment'
  UNION ALL
  SELECT r.number,r.id,r.occurred_at,-COALESCE(r.amount_minor,json_extract(e.details,'$.amountMinor')),
    COALESCE((SELECT SUM(json_extract(part.value,'$.amountMinor'))
      FROM json_each(e.details,'$.allocations') part
      WHERE json_extract(part.value,'$.kind') IN ('variant','items','delivery')),0)
  FROM seller_money_operations r JOIN observed o USING(number) JOIN buyer_order_events e ON e.id=r.id
  WHERE r.kind='returned'
), payment_timeline AS (
  SELECT number,id,at,
    SUM(COALESCE(delta,0)) OVER (PARTITION BY number ORDER BY id) AS net_paid,
    SUM(sale_refund) OVER (PARTITION BY number ORDER BY id) AS sale_refunded,
    SUM(sale_refund) OVER (PARTITION BY number) AS final_sale_refunded,
    COUNT(*) FILTER (WHERE delta IS NULL) OVER (PARTITION BY number ORDER BY id) AS unknown,
    MAX(id) OVER (PARTITION BY number) AS last_payment
  FROM payment_changes
), active_events AS (
  SELECT number,id,started AS at FROM completion_intervals
  UNION
  SELECT c.number,p.id,p.at FROM completion_intervals c JOIN payment_timeline p ON p.number=c.number
    AND p.id>c.id AND (c.stopped IS NULL OR p.id<c.stopped)
  UNION
  SELECT c.number,e.id,e.created_at FROM completion_intervals c JOIN fee_assignments f USING(number)
    JOIN buyer_order_events e ON e.id=f.last AND e.id>c.id AND (c.stopped IS NULL OR e.id<c.stopped)
  WHERE f.count=1
  UNION
  SELECT c.number,a.id,a.at FROM completion_intervals c JOIN composition_changes a USING(number)
    WHERE a.id>c.id AND (c.stopped IS NULL OR a.id<c.stopped)
), balances AS (
  SELECT o.number,m.at,o.qualifies_now,o.net_paid AS observed_net_paid,o.items_refunded+o.delivery_refunded AS current_sale_refunds,
    p.id AS payment_id,p.last_payment,p.unknown,p.net_paid,
    MAX(0,o.total_minor-COALESCE(p.sale_refunded,0)-COALESCE((
      SELECT SUM(a.delta) FROM composition_changes a WHERE a.number=o.number AND a.id>m.id
    ),0)) AS bill
  FROM observed o JOIN active_events m USING(number)
  LEFT JOIN payment_timeline p ON p.number=o.number
    AND p.id=(SELECT MAX(earlier.id) FROM payment_timeline earlier WHERE earlier.number=o.number AND earlier.id<=m.id)
  WHERE NOT o.uncertain_invoice AND (NOT o.needs_fee OR m.id>=o.last_fee_id)
), evidence AS (
  SELECT b.number,b.at,
    CASE WHEN b.bill=0 AND b.payment_id IS NULL THEN 1
      WHEN b.unknown=0 THEN b.net_paid>=b.bill
      ELSE b.payment_id=b.last_payment AND b.qualifies_now AND b.observed_net_paid>=b.bill END AS sufficient,
    CASE WHEN b.payment_id IS NULL THEN b.bill=0 OR NOT EXISTS (
      SELECT 1 FROM payment_timeline p WHERE p.number=b.number
    ) WHEN b.unknown>0 AND b.payment_id=b.last_payment AND b.qualifies_now THEN b.observed_net_paid>=b.bill
      ELSE b.unknown>0 OR b.net_paid>=b.bill END AS possible
  FROM balances b
  WHERE b.current_sale_refunds=COALESCE((
    SELECT p.final_sale_refunded FROM payment_timeline p WHERE p.number=b.number LIMIT 1
  ),0)
), bounds AS (
  SELECT o.*,
    COALESCE(
      MIN(CASE WHEN e.possible THEN e.at END),
      CASE WHEN o.qualifies_now OR o.uncertain_invoice THEN MAX(COALESCE(o.first_completion_at,o.created_at),
        COALESCE(o.first_fee_at,o.created_at)) END
    ) AS first_possible,
    COALESCE(
      MIN(CASE WHEN e.sufficient THEN e.at END),
      CASE WHEN o.qualifies_now THEN CAST(unixepoch('subsec')*1000 AS integer) END
    ) AS first_proven
  FROM observed o LEFT JOIN evidence e USING(number)
  GROUP BY o.number
)
INSERT INTO favorite_product_purchases(number,customer,qualified_at,amount_minor,qualified_from,qualified_through)
SELECT number,customer,CASE WHEN first_possible=first_proven THEN first_proven END,
  CASE WHEN qualifies_now THEN MAX(0,items_minor-items_refunded) ELSE 0 END,
  CASE WHEN first_possible IS NOT first_proven THEN first_possible END,
  CASE WHEN first_possible IS NOT first_proven THEN first_proven END
FROM bounds WHERE first_possible IS NOT NULL
ON CONFLICT(number) DO UPDATE SET
  qualified_at=excluded.qualified_at,amount_minor=excluded.amount_minor,
  qualified_from=excluded.qualified_from,qualified_through=excluded.qualified_through;
