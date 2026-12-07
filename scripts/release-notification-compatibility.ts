import { createHash } from "node:crypto";

// The immutable old Worker is safe only with all three reviewed migrations and the matching runtime.
// The workflow still authorizes the exact candidate SHA and its successful Demo smoke.
export const notificationMigrationDigests: Record<string, string> = {
  "0051_order_notifications.sql": "ee1990899c73f5405ae78264bd013c2493691e19a06117c228e9de683e4a3e68",
  "0052_notification_rollback.sql": "a76520a4ebec136be34b03225a6d6940796f2c493ad7e09b1c85547e2226fa23",
  "0053_notification_claim_cursor.sql": "77652f7888eb1c7234281f4f8f05a3af8423ed28a02e2c5923e20928194de891",
};
const runtimeDigests: Record<string, string> = {
  "server/modules/seller-orders/notification-delivery.ts":
    "c146041a4bf3d3f13303f1020947f744f5322af7d2cc4f59c00731807b9bce40",
  "server/modules/seller-orders/notification-compatibility.ts":
    "ceef2698b90dd6f1a2042df3550df35800a54419405a4af4933083c334cb4c6e",
  "server/modules/seller-orders/notifications.ts": "a56a943da57d9c71d56d2361dc82f5955ccbcd6f5bcfe9d02aa549a3bd04112e",
  "server/modules/seller-orders/stock-notification.ts":
    "48c32be62382a5ae9746fee77e1692b8b2f0d163206ecec2dd1af369efa6ce53",
  "server/modules/seller-orders/workday-notifications.ts":
    "5e4c2887e438aa1e89100c7042d5423de4a68e7391f2dd01213166930bad89b6",
  "server/modules/seller-orders/notification-cleanup.ts":
    "d6b71323d2f4635eda5165ef637b5ba4606325fe6e08f57f449f9c6a0596260c",
  "server/modules/order-changes/write.ts": "35c3ac859fa4daeaf2cb05b53a7f203bb76cfa689c3d9401ef46bdf932bbc201",
  "server/modules/seller-orders/command.ts": "d03e772818b0d73feb2643a690290dfbacc6e83f209f4961054d886d7b476862",
  "server/modules/regular-orders/reminders.ts": "4dca28205392c4178a165927f20d3bf8b9f933e21c2bd2eea08624a09e4277de",
  "server/modules/regular-orders/program.ts": "8706f2a01af1221d2515cc7fd1df16cacde780cddac14d2eceeda82c5eca18e6",
  "server/modules/regular-orders/service.ts": "de576d70684742816e68997b8f46decc558bd103fca6c583e6fdf44ef63198c0",
  "server/modules/regular-orders/training.ts": "614a662451bc1b419476daec13bd6f048a1774535d759b38f5c8af14fce78729",
  "server/modules/personal-offers/notification.ts": "13b643b07f0687839d4ab2eeece931823862e73d998a400003ce364af38704bc",
  "server/backup/recovery-snapshot.ts": "c64e2acaba4bc7fcdd1979536157811f359016f039bf4d5b2342412a90888d84",
  "server/shop/migrations/index.ts": "e26824d7c1af141fb19e84e44ad35de4cadd833dbf86c322cfdf54c7e8f9565f",
  "server/shop/migrations/meta/_journal.json": "a83cf7c719122aeb9bb100a2bb2784214b42247cf07df459b8990a5fe6b09435",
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
