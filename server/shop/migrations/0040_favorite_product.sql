CREATE TABLE `favorite_product_choices` (
	`customer` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`state` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `favorite_product_program_events` (
	`revision` integer PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`created_at` integer NOT NULL,
	`state` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `favorite_product_purchases` (
	`number` integer PRIMARY KEY NOT NULL,
	`customer` text NOT NULL,
	`qualified_at` integer,
	`amount_minor` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `favorite_product_purchase_window` ON `favorite_product_purchases` (`customer`,`qualified_at`,`amount_minor`);
--> statement-breakpoint
-- Backfill only dates supported by both ledgers. A NULL date records that a legacy
-- completion was paid on import but its first qualifying instant is not recoverable.
WITH completion_intervals AS (
  SELECT e.order_number AS number, e.id, e.created_at AS started,
    (SELECT MIN(stop.id) FROM buyer_order_events stop WHERE stop.order_number=e.order_number
      AND stop.id>e.id AND stop.event IN ('order.rollback','order.cancel','order.cancelled')) AS stopped
  FROM buyer_order_events e
  WHERE e.event IN ('order.complete','order.markPickedUp') AND json_extract(e.details,'$.to')='completed'
), fee_assignments AS (
  SELECT order_number AS number,MAX(id) AS last,COUNT(*) AS count
  FROM buyer_order_events WHERE event='order.setDeliveryFee' GROUP BY order_number
), observed AS (
  SELECT o.number, o.customer, o.status,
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
      AND json_extract(o.snapshot,'$.fulfillment.payee')='shop'
      AND NOT COALESCE(json_extract(o.fulfillment_state,'$.finance.deliveryAssigned'),0),0) AS unresolved,
    COALESCE(json_extract(o.snapshot,'$.fulfillment.tariff')='after_order'
      AND json_extract(o.snapshot,'$.fulfillment.payee')='shop',0) AS needs_fee
  FROM orders o
  WHERE o.status='completed' OR o.number IN (SELECT number FROM completion_intervals)
),
payment_changes AS (
  SELECT m.number, m.id, m.occurred_at AS at, COALESCE(
    (SELECT json_extract(c.details,'$.previous.amountMinor') FROM buyer_order_events c
      WHERE c.order_number=m.number AND c.event='order.correctPayment' AND c.id>m.id
        AND c.id<COALESCE((SELECT MIN(n.id) FROM seller_money_operations n
          WHERE n.number=m.number AND n.kind='received' AND n.id>m.id),9223372036854775807)
      ORDER BY c.id LIMIT 1),
    m.amount_minor) AS delta
  FROM seller_money_operations m JOIN observed o USING(number)
  WHERE m.kind='received'
  UNION ALL
  SELECT c.order_number, c.id, c.created_at,
    json_extract(c.details,'$.current.amountMinor')-json_extract(c.details,'$.previous.amountMinor')
  FROM buyer_order_events c JOIN observed o ON o.number=c.order_number
  WHERE c.event='order.correctPayment'
),
payment_timeline AS (
  SELECT number, id, at,
    SUM(COALESCE(delta,0)) OVER (PARTITION BY number ORDER BY id) AS gross_paid,
    COUNT(*) FILTER (WHERE delta IS NULL) OVER (PARTITION BY number ORDER BY id) AS unknown,
    MAX(id) OVER (PARTITION BY number) AS last_payment
  FROM payment_changes
),
milestones AS (
  -- Receipt preceded handoff, or was recorded by the handoff itself.
  SELECT c.number,c.id,c.started AS at,p.id AS payment_id,p.gross_paid,p.unknown,p.last_payment,1 AS final_balance_visible
  FROM completion_intervals c JOIN payment_timeline p ON p.number=c.number
    AND p.id=(SELECT MAX(earlier.id) FROM payment_timeline earlier WHERE earlier.number=c.number AND earlier.id<=c.id)
  UNION ALL
  -- Full payment (or a correction) arrived while the order was completed.
  SELECT c.number,p.id,p.at,p.id,p.gross_paid,p.unknown,p.last_payment,0
  FROM completion_intervals c JOIN payment_timeline p ON p.number=c.number
    AND p.id>c.id AND (c.stopped IS NULL OR p.id<c.stopped)
  UNION ALL
  -- A single post-completion shop fee is a known boundary at which the bill first becomes final.
  SELECT c.number,e.id,e.created_at,p.id,p.gross_paid,p.unknown,p.last_payment,1
  FROM completion_intervals c JOIN fee_assignments f USING(number)
  JOIN observed o USING(number)
  JOIN buyer_order_events e ON e.id=f.last
  JOIN payment_timeline p ON p.number=c.number
    AND p.id=(SELECT MAX(earlier.id) FROM payment_timeline earlier WHERE earlier.number=c.number AND earlier.id<=e.id)
  WHERE o.needs_fee AND f.count=1 AND e.id>c.id AND (c.stopped IS NULL OR e.id<c.stopped)
),
qualified AS (
  SELECT o.number, MIN(m.at) AS qualified_at
  FROM observed o JOIN milestones m USING(number) LEFT JOIN fee_assignments f USING(number)
  WHERE (
    (m.unknown=0 AND m.gross_paid>=o.total_minor)
    OR (m.unknown>0 AND m.final_balance_visible AND m.payment_id=m.last_payment
      AND o.net_paid>=MAX(0,o.total_minor-o.items_refunded-o.delivery_refunded)
      AND NOT EXISTS (SELECT 1 FROM buyer_order_events correction WHERE correction.order_number=o.number
        AND correction.event='order.correctPayment'))
  )
  -- No exact old amount is available for an invoice changed after it may have qualified.
  AND NOT EXISTS (
    SELECT 1 FROM buyer_order_events e JOIN completion_intervals c ON c.number=e.order_number
    WHERE e.order_number=o.number AND e.id>c.id
      AND (e.event LIKE 'composition.%' OR (e.event='order.setDeliveryFee' AND o.needs_fee AND f.count>1))
  )
  AND NOT o.unresolved AND (NOT o.needs_fee OR f.last IS NULL OR m.id>=f.last)
  GROUP BY o.number
)
INSERT INTO favorite_product_purchases(number,customer,qualified_at,amount_minor)
SELECT o.number,o.customer,q.qualified_at,
  CASE WHEN q.qualified_at IS NULL OR o.status!='completed' OR o.unresolved
    OR o.net_paid<MAX(0,o.total_minor-o.items_refunded-o.delivery_refunded) THEN 0
    ELSE MAX(0,o.items_minor-o.items_refunded) END
FROM observed o LEFT JOIN qualified q USING(number)
WHERE q.qualified_at IS NOT NULL
  OR (o.status='completed' AND NOT o.unresolved
    AND o.net_paid>=MAX(0,o.total_minor-o.items_refunded-o.delivery_refunded));
