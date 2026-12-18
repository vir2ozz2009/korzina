import { cleanupMedia } from "../modules/media/cleanup";
import { cleanupRecords, rescheduleCleanup } from "./cleanup";
import { publishPlatformOrders } from "./order-projection";

export async function cleanupShop(
  storage: DurableObjectStorage,
  env: Pick<Env, "MEDIA" | "MEDIA_PUBLIC"> & Partial<Pick<Env, "PLATFORM">>,
  now = Date.now(),
  projectOrders = false,
) {
  const media = await cleanupMedia(storage, env, now);
  // Reserve one SQL each for selecting due tables and scheduling the next alarm.
  const schedule = { tables: 0 };
  const records = cleanupRecords(storage, now, (media.processed ? 2 : 4) - (projectOrders ? 2 : 0), schedule);
  const pendingOrders = projectOrders && (await publishPlatformOrders(storage, env.PLATFORM));
  await rescheduleCleanup(storage, pendingOrders || media.more || records, now, schedule.tables);
  return pendingOrders;
}
