import { mediaJsonSql } from "../catalog/queries";
// Existing zero-stock notices, with current counters. One bounded part of the workday read.
export const stockNotesSql = `(SELECT json_group_array(json_object('id',n.id,'productId',n.product_id,
 'name',p.name,'unit',coalesce(n.variant,''),'waitingCount',CASE WHEN n.variant_id IS NULL THEN p.waiting_count ELSE v.waiting_count END,
 'image',(SELECT ${mediaJsonSql} FROM product_photos pp JOIN media m ON m.id=pp.media_id
  WHERE pp.product_id=p.id AND m.ready=1 AND m.status='attached' ORDER BY pp.position LIMIT 1)))
 FROM (SELECT * FROM workday_notice WHERE kind='stock' AND remaining=0 AND recipient IS NULL ORDER BY created_at DESC,id DESC LIMIT 20) n
 JOIN products p ON p.id=n.product_id LEFT JOIN variants v ON v.id=n.variant_id
 WHERE p.published=1 AND p.visible=1 AND p.made_to_order=0 AND
 ((n.variant_id IS NOT NULL AND v.visible=1 AND v.stock=0) OR (n.variant_id IS NULL AND p.available_price IS NULL)))`;
