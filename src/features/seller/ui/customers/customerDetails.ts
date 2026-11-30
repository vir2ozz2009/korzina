import type { CustomerRef } from "../../../../shared/contracts/customer";
import { formatShopTimestamp } from "../../../../shared/datetime";
import { formatMinor } from "../../../../shared/money";

export function customerDetails(
  item: Pick<CustomerRef, "id" | "phone" | "confirmed"> & { inProgress?: number; lastOrderAt?: string },
  timeZone: string,
) {
  return [
    item.phone || "Телефон не указан",
    item.confirmed ? null : "Гость",
    item.lastOrderAt ? `Последний заказ: ${formatShopTimestamp(Date.parse(item.lastOrderAt), timeZone)}` : null,
    item.inProgress === undefined ? null : `В работе: ${item.inProgress}`,
    item.id.slice(0, 6),
  ]
    .filter(Boolean)
    .join(" · ");
}

const stageLabels: Record<string, string> = {
  placed: "Новый",
  accepted: "Принят",
  ready: "Готов",
  handed: "Передан",
  completed: "Выполнен",
  cancelled: "Отменён",
};
export function customerOrderDetails(
  order: { createdAt: number; stage: string; totalMinor?: number; currency?: string },
  timeZone: string,
) {
  return [
    formatShopTimestamp(order.createdAt, timeZone),
    stageLabels[order.stage] ?? order.stage,
    order.totalMinor !== undefined && order.currency ? formatMinor(order.totalMinor, order.currency) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
