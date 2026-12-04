import { nextSaleDeadline } from "../modules/catalog/sale-pause";
import { scheduleCompositionDeadline } from "../modules/order-changes/deadline";
import { scheduleRegular } from "../modules/regular-orders/reminders";
import { rescheduleCleanup } from "./cleanup";
import { hasPendingPlatformOrders } from "./order-projection";

export async function scheduleRecoveredShop(storage: DurableObjectStorage) {
  const state = { saleDeadline: nextSaleDeadline(storage), pendingOrders: hasPendingPlatformOrders(storage) };
  await rescheduleCleanup(storage, state.pendingOrders);
  if (state.saleDeadline !== null) {
    const current = await storage.getAlarm();
    if (current === null || current > state.saleDeadline) await storage.setAlarm(state.saleDeadline);
  }
  await scheduleCompositionDeadline(storage);
  await scheduleRegular(storage);
  return state;
}
