import type { RegularSelection } from "../../../src/shared/contracts/regular-orders";
import { calendarDate, shopDateTime, shopDayStart } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import { writeOffer } from "../promo/offers";
import { regularProgram } from "./program";

export type Subscription = {
  customer: string;
  enabled: number;
  period: 7 | 14 | 30;
  version: number;
  last_order: number;
  last_created: number;
  due_at: number | null;
  processed: number;
  issued: number;
  offer_id: string | null;
  token: string;
};
export const subscriptionColumns =
  "customer,enabled,period,version,last_order,last_created,due_at,processed,issued,offer_id,token";
export function subscription(storage: DurableObjectStorage, customer: string) {
  return storage.sql
    .exec<Subscription>(`SELECT ${subscriptionColumns} FROM regular_subscriptions WHERE customer=?`, customer)
    .toArray()[0];
}
export function countdown(created: number, period: number, zone: string) {
  const date = calendarDate(shopDateTime(created, zone).date, period);
  // Resolve 10:00 as wall time too, including days with an offset transition.
  let at = shopDayStart(date, zone) + 10 * 3_600_000;
  const local = shopDateTime(at, zone);
  const [hours, minutes] = local.time.split(":").map(Number);
  at += (600 - hours * 60 - minutes) * 60_000;
  return { date, at, throughDate: calendarDate(date, period - 1) };
}
function cancelRegularQueue(storage: DurableObjectStorage, customer: string) {
  storage.sql.exec(
    "UPDATE workday_notice_delivery SET outcome='revoked' WHERE (outcome IS NULL OR outcome='queued') AND event IN (SELECT id FROM workday_notice WHERE kind='regular' AND recipient=?)",
    customer.slice(9),
  );
}
export function disableRegular(storage: DurableObjectStorage, customer: string) {
  storage.sql.exec(
    "UPDATE regular_subscriptions SET enabled=0,version=version+1,due_at=NULL WHERE customer=? AND enabled=1",
    customer,
  );
  cancelRegularQueue(storage, customer);
  storage.sql.exec(
    "UPDATE carts SET regular_selection=NULL,revision=revision+1 WHERE customer=? AND regular_selection IS NOT NULL",
    customer,
  );
  return { ok: true as const };
}
export function changeRegularPeriod(
  storage: DurableObjectStorage,
  customer: string,
  period: 7 | 14 | 30,
  expectedVersion: number,
  zone: string,
  now = Date.now(),
) {
  const row = subscription(storage, customer);
  if (!row?.enabled) throw new ApiError("VALIDATION", "Включите регулярный заказ при оформлении");
  if (row.version !== expectedVersion) throw new ApiError("VERSION_CONFLICT", "Период изменился. Обновите профиль");
  if (row.period === period) return;
  const due = countdown(row.last_created, period, zone).at;
  storage.sql.exec(
    "UPDATE regular_subscriptions SET period=?,version=version+1,due_at=? WHERE customer=?",
    period,
    !row.processed && !row.issued && due > now ? due : null,
    customer,
  );
  cancelRegularQueue(storage, customer);
}
export function issueRegular(
  storage: DurableObjectStorage,
  customer: string,
  period: number,
  created: number,
  zone: string,
  promotions: boolean,
  now: number,
) {
  const program = regularProgram(storage);
  if (!program.active || !program.rateBps || !promotions) return null;
  const prior = subscription(storage, customer)?.offer_id;
  if (prior)
    storage.sql.exec(
      "UPDATE promo_offers SET state='disabled',revision=revision+1 WHERE id=? AND state='published'",
      prior,
    );
  const offer = writeOffer(
    storage,
    undefined,
    {
      action: "publish",
      revision: 0,
      terms: {
        name: "За регулярный заказ",
        kind: "automatic",
        discount: { type: "percent", value: program.rateBps },
        scope: { type: "all" },
        confirmed: true,
        personalLimit: 1,
        publicInCart: false,
        throughDate: countdown(created, period, zone).throughDate,
      },
    },
    "regular",
    zone,
    now,
  );
  storage.sql.exec(
    "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at,source) VALUES(?,?,'next',?,'regular')",
    offer.id,
    customer,
    now,
  );
  storage.sql.exec(
    "INSERT INTO personal_offer_events(id,offer_id,event,actor,created_at) VALUES(?,?,'issued','regular',?)",
    crypto.randomUUID(),
    offer.id,
    now,
  );
  return offer.id;
}
// Called within the ordinary checkout transaction, AFTER consuming its winning offer.
export function regularPurchase(
  storage: DurableObjectStorage,
  customer: string,
  number: number,
  selection: RegularSelection | undefined,
  zone: string,
  promotions: boolean,
  telegram: boolean,
  now: number,
) {
  const prior = subscription(storage, customer);
  if (!prior?.enabled && !selection) return;
  if (selection && (prior?.version ?? 0) !== selection.expectedVersion)
    throw new ApiError("VERSION_CONFLICT", "Период изменился. Проверьте корзину");
  const program = regularProgram(storage);
  if (selection && (!program.active || !telegram || selection.programVersion !== program.version))
    throw new ApiError("QUOTE_CHANGED", "Условия регулярного заказа изменились. Подтвердите обычный заказ");
  const period = selection?.period ?? prior?.period ?? 7;
  const due = countdown(now, period, zone).at;
  const offer =
    prior?.enabled && !prior.processed && telegram
      ? issueRegular(storage, customer, period, now, zone, promotions, now)
      : null;
  cancelRegularQueue(storage, customer);
  storage.sql.exec(
    `INSERT INTO regular_subscriptions(customer,enabled,period,version,last_order,last_created,due_at,processed,issued,offer_id,token)
    VALUES(?,1,?,?,?,?,?,0,?,?,?) ON CONFLICT(customer) DO UPDATE SET enabled=1,period=excluded.period,version=excluded.version,
    last_order=excluded.last_order,last_created=excluded.last_created,due_at=excluded.due_at,processed=0,issued=excluded.issued,offer_id=excluded.offer_id`,
    customer,
    period,
    (prior?.version ?? 0) + 1,
    number,
    now,
    due,
    offer ? 1 : 0,
    offer ?? prior?.offer_id ?? null,
    crypto.randomUUID(),
  );
  storage.sql.exec("UPDATE carts SET regular_selection=NULL WHERE customer=?", customer);
}
