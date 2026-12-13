ALTER TABLE order_chat ADD COLUMN completed_at INTEGER;
--> statement-breakpoint
ALTER TABLE order_chat ADD COLUMN customer TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
UPDATE order_chat SET customer=(SELECT customer FROM orders WHERE number=order_chat.order_number);
--> statement-breakpoint
UPDATE order_chat SET completed_at=(SELECT created_at FROM buyer_order_events e WHERE e.order_number=order_chat.order_number
AND (e.event IN ('order.complete','order.markPickedUp','order.cancel','order.cancelled')
 OR (e.event IN ('composition.expired','composition.answered') AND json_extract(e.details,'$.stage')='cancelled')) ORDER BY id DESC LIMIT 1);
--> statement-breakpoint
UPDATE order_chat SET completed_at=COALESCE(completed_at,(SELECT created_at FROM orders WHERE number=order_chat.order_number)) WHERE order_number IN (SELECT number FROM orders WHERE status IN ('completed','cancelled'));
--> statement-breakpoint
UPDATE order_chat SET completed_at=NULL WHERE order_number IN (SELECT number FROM orders WHERE status NOT IN ('completed','cancelled'));
--> statement-breakpoint
ALTER TABLE order_chat ADD COLUMN image TEXT;
--> statement-breakpoint
ALTER TABLE order_chat ADD COLUMN method TEXT;
--> statement-breakpoint
ALTER TABLE order_chat ADD COLUMN stage TEXT NOT NULL DEFAULT 'placed';
--> statement-breakpoint
ALTER TABLE order_chat ADD COLUMN composition_expires_at INTEGER;
--> statement-breakpoint
ALTER TABLE order_chat ADD COLUMN time_waiting INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE order_chat ADD COLUMN debt INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE order_chat SET stage=o.status,method=json_extract(o.snapshot,'$.receiving.mode'),image=json_extract(o.snapshot,'$.lines[0].image'),
 composition_expires_at=CASE WHEN o.status IN ('placed','accepted','ready') AND COALESCE(json_extract(o.fulfillment_state,'$.handedOff'),0)=0 THEN json_extract(o.fulfillment_state,'$.composition.expiresAt') END,
 time_waiting=o.status IN ('placed','accepted','ready') AND COALESCE(json_extract(o.fulfillment_state,'$.handedOff'),0)=0 AND COALESCE(json_extract(o.fulfillment_state,'$.timeChange.status')='pending' AND json_extract(o.fulfillment_state,'$.timeChange.by')='seller',0),
 debt=CASE WHEN o.status<>'cancelled' THEN COALESCE(json_extract(o.fulfillment_state,'$.debtMinor'),0) ELSE 0 END
 FROM orders o WHERE o.number=order_chat.order_number;
--> statement-breakpoint
DROP TRIGGER order_chat_project;
--> statement-breakpoint
CREATE TRIGGER order_chat_project AFTER INSERT ON buyer_order_events
WHEN NEW.event IN ('chat.buyer','chat.seller','order.accept','order.markReady','order.handOver','order.markPickedUp',
'order.complete','order.cancel','order.cancelled','order.recordPayment','composition.proposed','composition.applied',
'composition.answered','composition.expired','time.pending','time.accepted','time.withdrawn','time.kept') BEGIN
  INSERT INTO order_chat(order_number,last_at,last_preview,waiting,buyer_unread,seller_unread,completed_at,customer)
  VALUES(NEW.order_number,NEW.created_at,
    CASE WHEN NEW.event IN ('chat.buyer','chat.seller')
      THEN 'message:'||COALESCE(substr(json_extract(NEW.details,'$.text'),1,120),'Фото') ELSE NEW.event END,
    NEW.event='chat.buyer', NEW.event='chat.seller', NEW.event='chat.buyer', CASE WHEN NEW.event IN ('order.complete','order.markPickedUp','order.cancel','order.cancelled') OR (NEW.event IN ('composition.expired','composition.answered') AND json_extract(NEW.details,'$.stage')='cancelled') THEN NEW.created_at ELSE (SELECT CASE WHEN status IN ('completed','cancelled') THEN created_at END FROM orders WHERE number=NEW.order_number) END,
    (SELECT customer FROM orders WHERE number=NEW.order_number))
  ON CONFLICT(order_number) DO UPDATE SET last_at=excluded.last_at,last_preview=excluded.last_preview,
    waiting=excluded.waiting, completed_at=CASE WHEN NEW.event IN ('order.complete','order.markPickedUp','order.cancel','order.cancelled') OR (NEW.event IN ('composition.expired','composition.answered') AND json_extract(NEW.details,'$.stage')='cancelled') THEN NEW.created_at ELSE completed_at END, buyer_unread=buyer_unread+excluded.buyer_unread, seller_unread=seller_unread+excluded.seller_unread;
END;

--> statement-breakpoint
CREATE INDEX order_chat_buyer_cover ON order_chat(customer,last_at,order_number,last_preview,waiting,buyer_unread,seller_unread,completed_at,stage,composition_expires_at,time_waiting,debt,image,method);
--> statement-breakpoint
CREATE INDEX order_chat_buyer_closed ON order_chat(customer,completed_at) WHERE completed_at IS NOT NULL;
--> statement-breakpoint
CREATE TRIGGER order_chat_context AFTER UPDATE OF customer,status,fulfillment_state,snapshot ON orders BEGIN
  UPDATE order_chat SET customer=NEW.customer,stage=NEW.status,method=json_extract(NEW.snapshot,'$.receiving.mode'),image=json_extract(NEW.snapshot,'$.lines[0].image'),
    composition_expires_at=CASE WHEN NEW.status IN ('placed','accepted','ready') AND COALESCE(json_extract(NEW.fulfillment_state,'$.handedOff'),0)=0 THEN json_extract(NEW.fulfillment_state,'$.composition.expiresAt') END,
    time_waiting=NEW.status IN ('placed','accepted','ready') AND COALESCE(json_extract(NEW.fulfillment_state,'$.handedOff'),0)=0 AND COALESCE(json_extract(NEW.fulfillment_state,'$.timeChange.status')='pending' AND json_extract(NEW.fulfillment_state,'$.timeChange.by')='seller',0),
    debt=CASE WHEN NEW.status<>'cancelled' THEN COALESCE(json_extract(NEW.fulfillment_state,'$.debtMinor'),0) ELSE 0 END,
    completed_at=CASE WHEN NEW.status IN ('completed','cancelled') THEN COALESCE(completed_at,NEW.created_at) END
  WHERE order_number=NEW.number;
END;

--> statement-breakpoint
CREATE TRIGGER order_chat_initial AFTER INSERT ON order_chat BEGIN
  UPDATE order_chat SET stage=o.status,method=json_extract(o.snapshot,'$.receiving.mode'),image=json_extract(o.snapshot,'$.lines[0].image'),
    composition_expires_at=CASE WHEN o.status IN ('placed','accepted','ready') AND COALESCE(json_extract(o.fulfillment_state,'$.handedOff'),0)=0 THEN json_extract(o.fulfillment_state,'$.composition.expiresAt') END,
    time_waiting=o.status IN ('placed','accepted','ready') AND COALESCE(json_extract(o.fulfillment_state,'$.handedOff'),0)=0 AND COALESCE(json_extract(o.fulfillment_state,'$.timeChange.status')='pending' AND json_extract(o.fulfillment_state,'$.timeChange.by')='seller',0),
    debt=CASE WHEN o.status<>'cancelled' THEN COALESCE(json_extract(o.fulfillment_state,'$.debtMinor'),0) ELSE 0 END
    FROM orders o WHERE order_chat.order_number=NEW.order_number AND o.number=NEW.order_number;
END;
