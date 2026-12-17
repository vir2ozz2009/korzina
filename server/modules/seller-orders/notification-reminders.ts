import type { Schedule } from "../../../src/shared/contracts/receiving-time";
import { calendarDate, shopDateTime, shopDayStart } from "../../../src/shared/datetime";
import { shopTimeZoneSql } from "../../shop/time-zone";
import { orderWorkflow } from "../checkout/order-workflow";
import { intervalStart, scheduleClock, scheduledPeriods } from "../fulfillment/schedule";
import { type Notice, rowFor } from "./notification-model";

type Wait = {
  id: string;
  kind: string;
  order_number: number;
  token: string | null;
  created_at: number;
  assigned_at: number;
  day: string | null;
  due_at: number | null;
  eligible_at: number | null;
  state: string;
};
const dayMs = 86_400_000;
const waitColumns = "id,kind,order_number,token,created_at,assigned_at,day,due_at,eligible_at,state";
export function reminderZone(storage: DurableObjectStorage) {
  return storage.sql.exec<{ zone: string }>(`SELECT ${shopTimeZoneSql} AS zone`).one().zone;
}
export function nextReminderOpening(storage: DurableObjectStorage, at: number): number | null {
  const saved = storage.sql
    .exec<{ value: string }>("SELECT value FROM settings WHERE key='receiving_schedule'")
    .toArray()[0];
  const hours = saved ? (JSON.parse(saved.value) as Schedule).delivery : undefined;
  if (!hours || !Object.values(hours.days).some((periods) => periods.length)) return null;
  const clock = scheduleClock(reminderZone(storage), at);
  // closedDates is bounded to 366 dates; a weekly opening must occur within 373 days.
  for (let offset = 0; offset < 374; offset++) {
    const date = calendarDate(clock.today, offset);
    for (const range of scheduledPeriods(hours, date).toSorted((a, b) => a.start.localeCompare(b.start))) {
      const start = intervalStart(clock.formatter, date, range.start);
      const end =
        range.end === "24:00"
          ? shopDayStart(calendarDate(date, 1), reminderZone(storage))
          : intervalStart(clock.formatter, date, range.end);
      if (end > at && Number.isFinite(start)) return Math.max(at, start);
    }
  }
  return null;
}
function waitFor(storage: DurableObjectStorage, id: string) {
  return storage.sql.exec<Wait>(`SELECT ${waitColumns} FROM notification_waits WHERE id=?`, id).toArray()[0];
}
function timing(
  storage: DurableObjectStorage,
  wait: Wait,
  now: number,
): { due: number | null; expires?: number; eligible?: number } | undefined {
  if (wait.state === "done") return;
  const order = rowFor(storage, wait.order_number);
  if (!order || order.status === "cancelled") return;
  if (wait.kind === "reminder.accept") {
    if (order.status !== "placed") return;
  } else if (wait.kind === "reminder.receipt") {
    const topUp = orderWorkflow(order).topUp;
    if (wait.id.startsWith("remind:topup:")) {
      if (topUp?.status !== "pending_review" || topUp.proof !== wait.token) return;
    } else if (order.payment_status !== "pending_review" || order.proof_media_id !== wait.token) return;
  } else {
    const snapshot = JSON.parse(order.snapshot);
    const date: string | undefined = snapshot.time?.date;
    const zone = reminderZone(storage);
    if (["ready", "handed", "completed"].includes(order.status)) return;
    if (!date) return { due: null };
    const due = intervalStart(scheduleClock(zone, now).formatter, date, "09:00");
    if (shopDateTime(now, zone).date > date) return;
    if (shopDateTime(order.created_at, zone).date === date || wait.assigned_at > due) return { due: null };
    return { due, expires: shopDayStart(calendarDate(date, 1), zone) };
  }
  const deadline = wait.created_at + (wait.kind === "reminder.accept" ? 15 : 30) * 60_000;
  const due = nextReminderOpening(storage, Math.max(deadline, now));
  const first =
    wait.eligible_at === null ? nextReminderOpening(storage, deadline) : wait.eligible_at < 0 ? due : wait.eligible_at;
  if (first !== null && first + dayMs <= now) return;
  const eligible = first !== null && first <= now ? first : due;
  return { due, eligible: eligible ?? -1, expires: eligible === null ? undefined : eligible + dayMs };
}
function retire(storage: DurableObjectStorage, wait: Wait) {
  storage.sql.exec("UPDATE notification_waits SET state='done',due_at=NULL WHERE id=?", wait.id);
  storage.sql.exec("UPDATE workday_notice SET expanded=1 WHERE id=?", wait.id);
  storage.sql.exec(
    "UPDATE workday_notice_delivery SET outcome='superseded' WHERE event=? AND (outcome IS NULL OR outcome='queued')",
    wait.id,
  );
}
export async function prepareReminders(storage: DurableObjectStorage, now: number) {
  const waits = storage.sql
    .exec<Wait>(
      `SELECT ${waitColumns} FROM notification_waits WHERE state IN ('waiting','queued') AND due_at<=? ORDER BY due_at LIMIT 40`,
      now,
    )
    .toArray();
  const lastOrder = waits.at(-1)?.order_number;
  if (lastOrder) {
    const ids = new Set(waits.map((wait) => wait.id));
    waits.push(
      ...storage.sql
        .exec<Wait>(
          `SELECT ${waitColumns} FROM notification_waits WHERE order_number=? AND state IN ('waiting','queued') AND due_at<=?`,
          lastOrder,
          now,
        )
        .toArray()
        .filter((wait) => !ids.has(wait.id)),
    );
  }
  for (const wait of waits) {
    const next = timing(storage, wait, now);
    if (!next) {
      retire(storage, wait);
      continue;
    }
    if (wait.state === "queued") {
      const notice = storage.sql.exec<Notice>("SELECT * FROM workday_notice WHERE id=?", wait.id).toArray()[0];
      if (notice) {
        const due = next.due ?? Number.MAX_SAFE_INTEGER;
        storage.sql.exec(
          "UPDATE workday_notice SET due_at=?,expires_at=? WHERE id=?",
          due,
          next.expires ?? (due === Number.MAX_SAFE_INTEGER ? due : due + dayMs),
          wait.id,
        );
        storage.sql.exec(
          "UPDATE workday_notice_delivery SET due_at=CASE WHEN attempts=0 THEN ? ELSE MAX(due_at,?) END WHERE event=? AND (outcome IS NULL OR outcome='queued')",
          due,
          due,
          wait.id,
        );
      }
      storage.sql.exec(
        "UPDATE notification_waits SET due_at=NULL,eligible_at=? WHERE id=?",
        next.eligible ?? null,
        wait.id,
      );
      continue;
    }
    storage.transactionSync(() => {
      storage.sql.exec(
        "UPDATE notification_waits SET due_at=?,eligible_at=? WHERE id=? AND state='waiting'",
        next.due,
        next.eligible ?? null,
        wait.id,
      );
      if (next.due === null || next.due > now) return;
      const order = rowFor(storage, wait.order_number);
      if (!order) return;
      storage.sql.exec(
        `INSERT OR IGNORE INTO workday_notice(id,kind,order_number,recipient,created_at,due_at,expires_at,revision)
        VALUES(?,?,?,?,?,?,?,?)`,
        wait.id,
        wait.kind,
        wait.order_number,
        wait.kind === "reminder.morning" &&
          /^telegram:\d+$/u.test(order.customer) &&
          JSON.parse(order.snapshot).telegramLinked
          ? order.customer.slice(9)
          : null,
        wait.created_at,
        next.due,
        next.expires ?? next.due + dayMs,
        order.version,
      );
      // A morning without a Telegram channel is terminal, never a seller event.
      if (
        wait.kind === "reminder.morning" &&
        !storage.sql.exec("SELECT 1 FROM workday_notice WHERE id=? AND recipient IS NOT NULL", wait.id).toArray().length
      )
        storage.sql.exec("UPDATE workday_notice SET expanded=1 WHERE id=?", wait.id);
      storage.sql.exec("UPDATE notification_waits SET state='queued',due_at=NULL WHERE id=?", wait.id);
    });
  }
  const due = storage.sql
    .exec<{ due: number | null }>(
      "SELECT min(due_at) AS due FROM notification_waits WHERE state IN ('waiting','queued')",
    )
    .one().due;
  if (due !== null) {
    const alarm = await storage.getAlarm();
    if (alarm === null || alarm > Math.max(now + 1000, due)) await storage.setAlarm(Math.max(now + 1000, due));
  }
}
// Re-evaluate queued causes after edits, configuration changes and backoff, before any send.
export function prepareReminderNotice(storage: DurableObjectStorage, notice: Notice, now: number) {
  if (!notice.kind.startsWith("reminder.")) return true;
  const wait = waitFor(storage, notice.id);
  const next = wait && timing(storage, wait, now);
  if (!wait || !next) {
    if (wait) retire(storage, wait);
    return false;
  }
  const due = next.due;
  if (due === null || due > now) {
    const deferred = due ?? Number.MAX_SAFE_INTEGER;
    const expires = next.expires ?? notice.expires_at;
    storage.sql.exec("UPDATE workday_notice SET due_at=?,expires_at=? WHERE id=?", deferred, expires, notice.id);
    storage.sql.exec(
      "UPDATE workday_notice_delivery SET due_at=MAX(due_at,?) WHERE event=? AND (outcome IS NULL OR outcome='queued')",
      deferred,
      notice.id,
    );
    return false;
  }
  if (notice.expires_at >= Number.MAX_SAFE_INTEGER)
    storage.sql.exec("UPDATE workday_notice SET expires_at=? WHERE id=?", next.expires ?? now + dayMs, notice.id);
  return true;
}
export function reminderCurrent(storage: DurableObjectStorage, notice: Notice, now: number) {
  if (!notice.kind.startsWith("reminder.")) return true;
  const wait = waitFor(storage, notice.id);
  const next = wait && timing(storage, wait, now);
  return !!next && next.due !== null && next.due <= now;
}

export function finishReminderWaits(storage: DurableObjectStorage) {
  storage.sql.exec(`UPDATE notification_waits SET state='done',due_at=NULL WHERE id IN (
    SELECT w.id FROM notification_waits w JOIN workday_notice e ON e.id=w.id WHERE w.state='queued' AND e.expanded=1
    AND NOT EXISTS(SELECT 1 FROM workday_notice_delivery d WHERE d.event=e.id AND (d.outcome IS NULL OR d.outcome IN ('queued','unknown'))) LIMIT 100)`);
}
