import type { MethodSchedule, Schedule } from "../../../src/shared/contracts/receiving-time";
import type { SaveReceivingHours } from "../../../src/shared/contracts/seller-receiving";
import { workingDayHours } from "../../../src/shared/receiving-hours";

export function readWorkingHours(storage: DurableObjectStorage): Pick<MethodSchedule, "days" | "closedDates"> | null {
  const saved = Object.fromEntries(
    storage.sql
      .exec<{ key: string; value: string }>(
        "SELECT key,value FROM settings WHERE key IN ('seller_receiving_hours','receiving_schedule')",
      )
      .toArray()
      .map(({ key, value }) => [key, JSON.parse(value)]),
  ) as { seller_receiving_hours?: Omit<SaveReceivingHours, "expectedRevision">; receiving_schedule?: Schedule };
  const form = saved.seller_receiving_hours;
  const legacy = saved.receiving_schedule?.delivery;
  const source = form?.delivery ?? legacy;
  if (!source) return null;
  return {
    days: Object.fromEntries(Object.entries(source.days).map(([day, periods]) => [day, workingDayHours(periods)])),
    closedDates: form?.closedDates ?? legacy?.closedDates,
  };
}
