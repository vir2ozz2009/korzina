DROP TRIGGER IF EXISTS regular_order_mark;
--> statement-breakpoint
DROP INDEX seller_orders_regular_stage_time;
--> statement-breakpoint
CREATE INDEX seller_orders_regular_stage_time ON seller_order_index(regular,stage,receiving_at,number) WHERE regular=1;
--> statement-breakpoint
DROP TRIGGER seller_order_inserted;
--> statement-breakpoint
CREATE TRIGGER seller_order_inserted AFTER INSERT ON orders BEGIN
  INSERT INTO seller_order_index(number,stage,method,receiving_at,created_at,name,phone,currency,total_minor,payment_status,packed,lines,revision,debt_minor,refund_minor,name_key,regular)
  SELECT NEW.number, NEW.status, COALESCE(json_extract(NEW.snapshot, '$.receiving.mode'), 'pickup') AS method,
  COALESCE(json_extract(NEW.snapshot, '$.time.date') || 'T' || COALESCE(substr(json_extract(NEW.snapshot, '$.time.slotId'), 1, 5), '23:59'), '') AS receiving_at,
  NEW.created_at, json_extract(NEW.snapshot, '$.customerName') AS name, json_extract(NEW.snapshot, '$.phone') AS phone,
  COALESCE(json_extract(NEW.snapshot, '$.currency'), '') AS currency, COALESCE(json_extract(NEW.snapshot, '$.totalMinor'), 0) AS total_minor,
  NEW.payment_status, COALESCE(json_array_length(NEW.fulfillment_state, '$.packed'), 0) AS packed,
  COALESCE(json_array_length(NEW.snapshot, '$.lines'), 0) AS lines,
  NEW.version,
  CASE WHEN NEW.status='cancelled' THEN 0 ELSE COALESCE(json_extract(NEW.fulfillment_state, '$.debtMinor'),0) END,
  COALESCE(json_extract(NEW.fulfillment_state, '$.refundMinor'),0),
  json_extract(NEW.snapshot, '$.customerNameKey'),COALESCE(json_extract(NEW.snapshot, '$.regular'),0);
  UPDATE settings SET value=CAST(value AS INTEGER)+1 WHERE key='seller_orders_revision';
END;

--> statement-breakpoint
DROP TRIGGER seller_order_updated;
--> statement-breakpoint
CREATE TRIGGER seller_order_updated AFTER UPDATE OF status,payment_status,proof_media_id,snapshot,fulfillment_state ON orders BEGIN
  INSERT OR REPLACE INTO seller_order_index(number,stage,method,receiving_at,created_at,name,phone,currency,total_minor,payment_status,packed,lines,revision,debt_minor,refund_minor,name_key,regular)
  SELECT NEW.number, NEW.status, COALESCE(json_extract(NEW.snapshot, '$.receiving.mode'), 'pickup') AS method,
  COALESCE(json_extract(NEW.snapshot, '$.time.date') || 'T' || COALESCE(substr(json_extract(NEW.snapshot, '$.time.slotId'), 1, 5), '23:59'), '') AS receiving_at,
  NEW.created_at, json_extract(NEW.snapshot, '$.customerName') AS name, json_extract(NEW.snapshot, '$.phone') AS phone,
  COALESCE(json_extract(NEW.snapshot, '$.currency'), '') AS currency, COALESCE(json_extract(NEW.snapshot, '$.totalMinor'), 0) AS total_minor,
  NEW.payment_status, COALESCE(json_array_length(NEW.fulfillment_state, '$.packed'), 0) AS packed,
  COALESCE(json_array_length(NEW.snapshot, '$.lines'), 0) AS lines,
  NEW.version,
  CASE WHEN NEW.status='cancelled' THEN 0 ELSE COALESCE(json_extract(NEW.fulfillment_state, '$.debtMinor'),0) END,
  COALESCE(json_extract(NEW.fulfillment_state, '$.refundMinor'),0),
  json_extract(NEW.snapshot, '$.customerNameKey'),COALESCE(json_extract(NEW.snapshot, '$.regular'),0);
  UPDATE settings SET value=CAST(value AS INTEGER)+1 WHERE key='seller_orders_revision';
END;
