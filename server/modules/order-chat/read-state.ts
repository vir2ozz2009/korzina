// These read expressions share the same current-order rules in profile, inbox and access checks.
const chatWriteWindow = 7 * 86_400_000;
export const chatClosedAtSql = `CASE WHEN o.status IN ('completed','cancelled')
  THEN COALESCE(c.completed_at,o.created_at)+${chatWriteWindow} END`;
export const compositionPendingSql = `o.status IN ('placed','accepted','ready')
  AND COALESCE(json_extract(o.fulfillment_state,'$.handedOff'),0)=0
  AND json_extract(o.fulfillment_state,'$.composition.expiresAt')>?`;
const timePendingSql = `o.status IN ('placed','accepted','ready')
  AND COALESCE(json_extract(o.fulfillment_state,'$.handedOff'),0)=0
  AND json_extract(o.fulfillment_state,'$.timeChange.status')='pending'
  AND json_extract(o.fulfillment_state,'$.timeChange.by')='seller'`;
export const buyerWaitingSql = `((${compositionPendingSql}) OR (${timePendingSql})
  OR (o.status<>'cancelled' AND COALESCE(json_extract(o.fulfillment_state,'$.debtMinor'),0)>0))`;
