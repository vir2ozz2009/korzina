import { decryptBotToken } from "../../auth/bot-token";
import type { AuthSecrets } from "../../auth/config";
import { TelegramRequestError, telegramApi } from "../../auth/telegram-api";
import { type BroadcastMessage, telegramBroadcast } from "./message";

export async function scheduleBroadcasts(storage: DurableObjectStorage, now = Date.now()) {
  const due = storage.sql
    .exec<{ due: number | null }>(
      `SELECT MIN(due) AS due FROM (
    SELECT MAX(d.due_at,?) AS due FROM workday_notice_delivery d JOIN workday_notice e ON e.id=d.event WHERE e.kind='broadcast' AND (d.outcome IS NULL OR d.outcome='queued')
    UNION ALL SELECT MAX(due_at,?) FROM broadcast_receipts WHERE delete_outcome='queued'
    UNION ALL SELECT retire_at FROM broadcasts WHERE encrypted IS NOT NULL)`,
      now + 1000,
      now + 1000,
    )
    .one().due;
  if (due !== null) {
    const current = await storage.getAlarm();
    if (current === null || current > due) await storage.setAlarm(due);
  }
}
function retryTime(error: TelegramRequestError, attempts: number, now: number) {
  return (
    now + Math.ceil(Math.max(error.retryAfterMs, Math.min(3_600_000, 10_000 * 2 ** attempts) * (1 + Math.random() / 4)))
  );
}
export async function dispatchBroadcasts(
  storage: DurableObjectStorage,
  env: AuthSecrets,
  shop: string,
  now = Date.now(),
) {
  const sql = storage.sql;
  // History survives; transport keys, encrypted credentials and recipient details do not.
  const expired = sql
    .exec<{ id: string }>("SELECT id FROM broadcasts WHERE retire_at<=? AND encrypted IS NOT NULL LIMIT 100", now)
    .toArray();
  storage.transactionSync(() => {
    for (const { id } of expired) {
      sql.exec("DELETE FROM broadcast_receipts WHERE broadcast=?", id);
      sql.exec("DELETE FROM workday_notice_delivery WHERE event=?", id);
      sql.exec("DELETE FROM workday_notice WHERE id=?", id);
      sql.exec("UPDATE broadcasts SET encrypted=NULL,request_key=NULL WHERE id=?", id);
    }
  });
  // Every alarm drains due order work before broadcasts. Never consume the order budget.
  if (
    sql
      .exec(
        `SELECT 1 FROM workday_notice e LEFT JOIN workday_notice_delivery d ON d.event=e.id
    WHERE e.kind<>'broadcast' AND e.expires_at>? AND ((e.expanded=0 AND e.due_at<=?) OR ((d.outcome IS NULL OR d.outcome='queued') AND d.due_at<=?)) LIMIT 1`,
        now,
        now,
        now,
      )
      .toArray().length
  ) {
    await scheduleBroadcasts(storage, now);
    return;
  }
  const jobs = sql
    .exec<{
      id: string;
      chat: string;
      attempts: number;
      bot: string;
      encrypted: string;
      message: string;
      expires: number;
    }>(
      `SELECT b.id,d.recipient AS chat,d.attempts,b.bot,b.encrypted,b.message,e.expires_at AS expires
    FROM workday_notice_delivery d JOIN workday_notice e ON e.id=d.event JOIN broadcasts b ON b.id=e.id
    WHERE e.kind='broadcast' AND b.encrypted IS NOT NULL AND (d.outcome IS NULL OR d.outcome='queued') AND d.due_at<=? ORDER BY d.due_at LIMIT 20`,
      now,
    )
    .toArray();
  for (const job of jobs) {
    if (job.expires <= now) {
      sql.exec(
        "UPDATE workday_notice_delivery SET outcome='failed' WHERE event=? AND recipient=? AND (outcome IS NULL OR outcome='queued')",
        job.id,
        job.chat,
      );
      continue;
    }
    if (
      !sql.exec(
        "UPDATE workday_notice_delivery SET outcome='sending',operation='broadcast',modern_claim=modern_claim+1 WHERE event=? AND recipient=? AND (outcome IS NULL OR outcome='queued')",
        job.id,
        job.chat,
      ).rowsWritten
    )
      continue;
    try {
      const token = await decryptBotToken(job.encrypted, shop, env.ENCRYPTION_KEY);
      const message = telegramBroadcast(JSON.parse(job.message) as BroadcastMessage, job.chat);
      const result = (await telegramApi(token, message.method, message.body)) as { message_id?: number; date?: number };
      if (!Number.isSafeInteger(result.message_id) || !Number.isSafeInteger(result.date)) continue;
      storage.transactionSync(() => {
        const sentAt = Number(result.date) * 1000;
        sql.exec(
          "INSERT INTO broadcast_receipts(broadcast,chat,message_id,sent_at) VALUES(?,?,?,?)",
          job.id,
          job.chat,
          Number(result.message_id),
          sentAt,
        );
        sql.exec("UPDATE workday_notice_delivery SET outcome='sent' WHERE event=? AND recipient=?", job.id, job.chat);
        sql.exec(
          "UPDATE broadcasts SET delivered=delivered+1,retire_at=MAX(retire_at,?) WHERE id=?",
          sentAt + 48 * 3_600_000,
          job.id,
        );
      });
    } catch (error) {
      if (error instanceof TelegramRequestError && error.retryable && job.attempts < 7) {
        const due = retryTime(error, job.attempts, now);
        sql.exec(
          "UPDATE workday_notice_delivery SET outcome=NULL,due_at=?,attempts=attempts+1 WHERE event=? AND recipient=?",
          due,
          job.id,
          job.chat,
        );
        if (error.retryAfterMs) {
          sql.exec(
            "UPDATE workday_notice_delivery SET due_at=MAX(due_at,?) WHERE event IN (SELECT id FROM broadcasts WHERE bot=?) AND (outcome IS NULL OR outcome='queued')",
            due,
            job.bot,
          );
          break;
        }
      } else if (error instanceof TelegramRequestError && error.permanent) {
        sql.exec("UPDATE workday_notice_delivery SET outcome='failed' WHERE event=? AND recipient=?", job.id, job.chat);
        if (error.failure.httpStatus === 403 || error.telegram.description === "Bad Request: chat not found")
          sql.exec(
            "UPDATE notification_channels SET available=0 WHERE bot=? AND customer=?",
            job.bot,
            `telegram:${job.chat}`,
          );
      }
      // No confirmed rejection: retain unknown and never automatically resend.
    } finally {
      sql.exec(
        "UPDATE workday_notice_delivery SET outcome='unknown' WHERE event=? AND recipient=? AND outcome='sending'",
        job.id,
        job.chat,
      );
    }
  }
  await deleteBroadcastMessages(storage, env, shop, now, Math.max(0, 20 - jobs.length));
  await scheduleBroadcasts(storage, now);
}
async function deleteBroadcastMessages(
  storage: DurableObjectStorage,
  env: AuthSecrets,
  shop: string,
  now: number,
  budget: number,
) {
  const sql = storage.sql;
  const jobs = sql
    .exec<{
      broadcast: string;
      chat: string;
      message_id: number;
      sent_at: number;
      attempts: number;
      encrypted: string;
    }>(
      `SELECT r.*,b.encrypted FROM broadcast_receipts r JOIN broadcasts b ON b.id=r.broadcast
    WHERE r.delete_outcome='queued' AND r.due_at<=? AND b.encrypted IS NOT NULL ORDER BY r.due_at LIMIT ?`,
      now,
      budget,
    )
    .toArray();
  for (const job of jobs) {
    if (
      !sql.exec(
        "UPDATE broadcast_receipts SET delete_outcome='unknown' WHERE broadcast=? AND chat=? AND delete_outcome='queued'",
        job.broadcast,
        job.chat,
      ).rowsWritten
    )
      continue;
    if (job.sent_at <= now - 48 * 3_600_000) continue;
    try {
      const token = await decryptBotToken(job.encrypted, shop, env.ENCRYPTION_KEY);
      const result = await telegramApi(token, "deleteMessage", { chat_id: job.chat, message_id: job.message_id });
      if (result === true) deleted(storage, job.broadcast, job.chat);
    } catch (error) {
      if (
        error instanceof TelegramRequestError &&
        error.telegram.description === "Bad Request: message to delete not found"
      )
        deleted(storage, job.broadcast, job.chat);
      else if (error instanceof TelegramRequestError && error.retryable && job.attempts < 7)
        sql.exec(
          "UPDATE broadcast_receipts SET delete_outcome='queued',due_at=?,attempts=attempts+1 WHERE broadcast=? AND chat=?",
          retryTime(error, job.attempts, now),
          job.broadcast,
          job.chat,
        );
    }
  }
}
function deleted(storage: DurableObjectStorage, id: string, chat: string) {
  storage.transactionSync(() => {
    const changed = storage.sql.exec(
      "UPDATE broadcast_receipts SET deleted=1,delete_outcome='deleted' WHERE broadcast=? AND chat=? AND deleted=0",
      id,
      chat,
    ).rowsWritten;
    if (changed) storage.sql.exec("UPDATE broadcasts SET deleted=deleted+1 WHERE id=?", id);
  });
}
