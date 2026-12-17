import { env } from "cloudflare:workers";
import { connectStaffChat } from "../../platform/team/bot";
import { sellerFixture } from "../../testing/auth";
import { notificationFixture, notificationShop } from "./notification.testing";
import { rowFor } from "./notification-model";
import { recordOrderWaits } from "./notification-waits";

export const reminderNow = Date.parse("2026-12-17T03:00:00Z"); // 10:00 in the shop
export async function reminderFixture(permissions?: ("orders" | "payments")[]) {
  const fixture = await notificationFixture();
  const seller = await sellerFixture(notificationShop, permissions ? "employee" : "owner", permissions);
  if (permissions)
    await env.PLATFORM.prepare("UPDATE memberships SET team_role='custom' WHERE shop_id=? AND account_id=?")
      .bind(notificationShop, seller.accountId)
      .run();
  const chat = "990000444";
  await env.PLATFORM.prepare("UPDATE accounts SET telegram_id=NULL WHERE telegram_id=?").bind(chat).run();
  await env.PLATFORM.prepare("UPDATE accounts SET telegram_id=? WHERE id=?").bind(chat, seller.accountId).run();
  await connectStaffChat(env.PLATFORM, notificationShop, fixture.bot.id, chat);
  return { ...fixture, chat, seller };
}
export function reminderOrder(storage: DurableObjectStorage, original: number, created = reminderNow, receipt = false) {
  const row = rowFor(storage, original);
  if (!row) throw new Error("Missing fixture");
  storage.sql.exec("UPDATE orders SET proof_media_id=NULL WHERE number=?", original);
  const number = storage.sql
    .exec<{ number: number }>(
      `INSERT INTO orders(customer,created_at,status,payment_status,snapshot,proof_media_id,fulfillment_state)
    VALUES(?,?,'placed',?,?,?,?) RETURNING number`,
      row.customer,
      created,
      receipt ? "pending_review" : "unpaid",
      row.snapshot,
      receipt ? row.proof_media_id : null,
      "{}",
    )
    .one().number;
  const days = Object.fromEntries(
    ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((d) => [d, [{ start: "09:00", end: "20:00" }]]),
  );
  storage.sql.exec(
    `INSERT INTO settings(key,value) VALUES('receiving_schedule',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`,
    JSON.stringify({
      timeZone: "Asia/Ho_Chi_Minh",
      delivery: { mode: "after_order", days },
      pickup: { mode: "slots", days: {} },
    }),
  );
  recordOrderWaits(storage, number, created);
  storage.sql.exec("DELETE FROM workday_notice");
  return number;
}
