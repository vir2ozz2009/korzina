import type { CustomerRef } from "../../../../shared/contracts/customer";
import { formatShopTimestamp } from "../../../../shared/datetime";

export function customerDetails(
  item: Pick<CustomerRef, "id" | "phone" | "confirmed"> & { inProgress?: number; lastOrderAt?: string },
  timeZone: string,
) {
  return [
    item.phone || "Телефон не указан",
    item.confirmed ? null : "Гость",
    item.lastOrderAt ? formatShopTimestamp(Date.parse(item.lastOrderAt), timeZone) : null,
    item.inProgress === undefined ? null : `В работе: ${item.inProgress}`,
    item.id.slice(0, 6),
  ]
    .filter(Boolean)
    .join(" · ");
}
