import { calendarDate, shopDateTime, shopDayStart } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import type { Seller } from "../../auth/roles";
import type { ShopEnv } from "../../shop/env";
import { processRegularDue } from "./reminders";
import { countdown, subscription } from "./service";

// Demo teaching clock: only the signed-in seller's OWN Telegram buyer, only in the
// shared training shop. Uses the production processor, never available in prod.
export async function prepareTrainingReminder(env: ShopEnv["Bindings"], actor: Seller, telegram: boolean) {
  if (env.appEnv === "production" || env.shop.slug !== "training-131-23c817fd")
    throw new ApiError("NOT_FOUND", "Недоступно");
  const id = await env.platform
    .withSession("first-primary")
    .prepare("SELECT telegram_id FROM accounts WHERE id=?")
    .bind(actor.accountId)
    .first<string>("telegram_id");
  if (!id || !telegram) throw new ApiError("VALIDATION", "Войдите через Telegram магазина");
  const customer = `telegram:${id}`,
    row = subscription(env.storage, customer);
  if (!row?.enabled) throw new ApiError("VALIDATION", "Сначала оформите свой учебный регулярный заказ");
  const zone = env.timeZone ?? "Asia/Ho_Chi_Minh",
    now = Date.now(),
    today = shopDateTime(now, zone).date;
  const created = shopDayStart(calendarDate(today, -row.period), zone) + 2 * 3600000;
  const due = countdown(created, row.period, zone).at;
  env.storage.transactionSync(() => {
    env.storage.sql.exec(
      "UPDATE regular_subscriptions SET last_created=?,due_at=? WHERE customer=? AND processed=0",
      created,
      due,
      customer,
    );
    processRegularDue(env.storage, zone, true, env.features.promotions, Math.max(now, due), customer);
    env.storage.sql.exec(
      "UPDATE workday_notice_delivery SET due_at=? WHERE event IN (SELECT id FROM workday_notice WHERE kind='regular' AND recipient=?) AND (outcome IS NULL OR outcome='queued')",
      now,
      id,
    );
  });
  return { ok: true, processed: !!subscription(env.storage, customer)?.processed };
}
