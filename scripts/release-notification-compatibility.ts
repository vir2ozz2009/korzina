import { createHash } from "node:crypto";

// 0051 is safe for the previous Worker only with the reviewed 0052 and runtime claim/adoption guards.
// Authorization of the immutable candidate and its Demo run remains in release-authorize.ts.
export const notificationMigrationDigests: Record<string, string> = {
  "0051_order_notifications.sql": "ee1990899c73f5405ae78264bd013c2493691e19a06117c228e9de683e4a3e68",
  "0052_notification_rollback.sql": "a76520a4ebec136be34b03225a6d6940796f2c493ad7e09b1c85547e2226fa23",
};
const runtimeDigests: Record<string, string> = {
  "server/modules/seller-orders/notification-delivery.ts":
    "85f4346422cceb731720f98d71aa340efed022d94c44b70cbfbb6fbe662f3887",
  "server/modules/seller-orders/notification-compatibility.ts":
    "1871d57a3bd250bb2e4efbb2a10edcdf0f902cdf7090eb87e3443ceb6bdc685d",
  "server/modules/seller-orders/notifications.ts": "62f4d9620327c89942d9b3219c80af7a2a470f0beca75873c3736eceed7e7db1",
  "server/modules/seller-orders/stock-notification.ts":
    "48c32be62382a5ae9746fee77e1692b8b2f0d163206ecec2dd1af369efa6ce53",
  "server/modules/seller-orders/workday-notifications.ts":
    "c9da5bccf05db1684db19677cc9b11703e07e12ba3b5333e978918d316fa03bd",
  "server/modules/order-changes/write.ts": "35c3ac859fa4daeaf2cb05b53a7f203bb76cfa689c3d9401ef46bdf932bbc201",
  "server/modules/seller-orders/command.ts": "d03e772818b0d73feb2643a690290dfbacc6e83f209f4961054d886d7b476862",
  "server/modules/regular-orders/reminders.ts": "d553c0a674777208b97737a8b7bc4586321b0857b70716490f51592f1c9cf8f8",
};
export function notificationRuntimeMatches(read: (path: string) => string): boolean {
  try {
    return Object.entries(runtimeDigests).every(
      ([path, digest]) => createHash("sha256").update(read(path)).digest("hex") === digest,
    );
  } catch {
    return false;
  }
}
