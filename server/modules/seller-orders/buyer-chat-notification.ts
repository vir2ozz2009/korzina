import { signalBuyerOrders } from "../order-chat/live";
import { chatSummary, type Notice } from "./notification-model";
export function sendBuyerChatNotifications(storage: DurableObjectStorage, ctx: DurableObjectState, now: number) {
  const notices = storage.sql
    .exec<Notice>(
      "SELECT * FROM workday_notice WHERE expanded=0 AND kind='chat' AND recipient IS NOT NULL AND due_at<=? AND expires_at>? AND browser_done=0 LIMIT 20",
      now,
      now,
    )
    .toArray();
  for (const notice of notices) {
    if (
      !storage.sql.exec("UPDATE workday_notice SET browser_done=1 WHERE id=? AND browser_done=0", notice.id).rowsWritten
    )
      continue;
    const text = chatSummary(storage, notice);
    if (text && notice.order_number)
      signalBuyerOrders(ctx, notice.order_number, { id: notice.id, text: text.split("\n")[0] });
  }
}
