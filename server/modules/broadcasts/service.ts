import type { BroadcastInput, BroadcastRow } from "../../../src/shared/contracts/broadcasts";
import { ApiError } from "../../../src/shared/errors";
import type { Seller } from "../../auth/roles";
import type { CommandIdentity } from "../../middleware/idempotency";
import type { staffBot } from "../../platform/team/bot";
import type { ShopEnv } from "../../shop/env";
import { snapshotMessage } from "./message";

type Bot = NonNullable<Awaited<ReturnType<typeof staffBot>>>;
const pendingBroadcast = `(d.outcome IS NULL OR d.outcome='queued' OR d.outcome='sending')`;
export function activeBroadcast(storage: DurableObjectStorage) {
  return !!storage.sql
    .exec(
      `SELECT 1 FROM workday_notice_delivery d JOIN workday_notice e ON e.id=d.event WHERE e.kind='broadcast' AND ${pendingBroadcast} LIMIT 1`,
    )
    .toArray().length;
}
export function broadcastAudience(storage: DurableObjectStorage, bot: string) {
  return storage.sql
    .exec<{ total: number }>(
      `SELECT COUNT(*) AS total FROM notification_channels
    WHERE bot=? AND available=1 AND customer GLOB 'telegram:[1-9]*'
    AND substr(customer,10) NOT GLOB '*[^0-9]*'`,
      bot,
    )
    .one().total;
}
export function startBroadcast(
  env: ShopEnv["Bindings"],
  seller: Seller,
  bot: Bot | undefined,
  input: BroadcastInput,
  command: CommandIdentity,
  now = Date.now(),
) {
  const { storage } = env;
  return storage.transactionSync(() => {
    const previous = storage.sql
      .exec<{ id: string; fingerprint: string }>(
        "SELECT id,fingerprint FROM broadcasts WHERE actor=? AND request_key=?",
        seller.accountId,
        command.key,
      )
      .toArray()[0];
    if (previous) {
      if (previous.fingerprint !== command.fingerprint)
        throw new ApiError("IDEMPOTENCY_CONFLICT", "Ключ уже использован с другим сообщением");
      return { id: previous.id };
    }
    if (!bot) throw new ApiError("VALIDATION", "Бот магазина не подключён");
    if (activeBroadcast(storage)) throw new ApiError("VERSION_CONFLICT", "Рассылка отправляется");
    const message = snapshotMessage(env, seller, input);
    const recipients = broadcastAudience(storage, bot.id);
    if (!recipients) throw new ApiError("VALIDATION", "Пока некому отправлять");
    const id = crypto.randomUUID();
    storage.sql.exec(
      `INSERT INTO broadcasts(id,actor,request_key,fingerprint,message,bot,encrypted,photo_id,total,created_at,retire_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
      id,
      seller.accountId,
      command.key,
      command.fingerprint,
      JSON.stringify(message),
      bot.id,
      bot.encrypted,
      input.photoId,
      recipients,
      now,
      now + 3 * 86_400_000,
    );
    if (input.photoId) storage.sql.exec("UPDATE media SET status='attached',expires_at=NULL WHERE id=?", input.photoId);
    storage.sql.exec(
      "INSERT INTO workday_notice(id,kind,created_at,expires_at,expanded) VALUES(?,'broadcast',?,?,1)",
      id,
      now,
      now + 86_400_000,
    );
    // One set statement fixes the unique Telegram audience and jobs in this same transaction.
    storage.sql.exec(
      `INSERT INTO workday_notice_delivery(event,recipient,due_at,bot)
      SELECT ?,substr(customer,10),?,? FROM notification_channels WHERE bot=? AND available=1
      AND customer GLOB 'telegram:[1-9]*' AND substr(customer,10) NOT GLOB '*[^0-9]*'`,
      id,
      now,
      bot.id,
      bot.id,
    );
    return { id };
  });
}
export function broadcastHistory(storage: DurableObjectStorage, now = Date.now()): BroadcastRow[] {
  return storage.sql
    .exec<{
      id: string;
      createdAt: number;
      title: string;
      total: number;
      delivered: number;
      deleted: number;
      requested: number;
      active: number;
      deletable: number;
    }>(
      `SELECT b.id,b.created_at AS createdAt,
    COALESCE(NULLIF(json_extract(b.message,'$.title'),''),json_extract(b.message,'$.text')) AS title,
    b.total,b.delivered,b.deleted,b.deletion_requested AS requested,
    EXISTS(SELECT 1 FROM workday_notice_delivery d WHERE d.event=b.id AND ${pendingBroadcast}) AS active,
    EXISTS(SELECT 1 FROM broadcast_receipts r WHERE r.broadcast=b.id AND r.deleted=0 AND r.sent_at>? AND COALESCE(r.delete_outcome,'')<>'queued') AS deletable
    FROM broadcasts b ORDER BY b.created_at DESC,b.id DESC LIMIT 100`,
      now - 48 * 3_600_000,
    )
    .toArray()
    .map(({ deleted, requested, ...row }) => ({
      ...row,
      active: !!row.active,
      deletable: !row.active && !!row.deletable,
      deletionResult: requested ? `Удалено ${deleted} из ${row.delivered}` : null,
    }));
}
export function requestBroadcastDeletion(storage: DurableObjectStorage, id: string, now = Date.now()) {
  return storage.transactionSync(() => {
    const row = broadcastHistory(storage, now).find((row) => row.id === id);
    if (!row) throw new ApiError("NOT_FOUND", "Рассылка не найдена");
    if (row.active) throw new ApiError("VERSION_CONFLICT", "Рассылка отправляется");
    storage.sql.exec(
      "UPDATE broadcast_receipts SET delete_outcome='queued',due_at=?,attempts=0 WHERE broadcast=? AND deleted=0 AND sent_at>? AND COALESCE(delete_outcome,'')<>'queued'",
      now,
      id,
      now - 48 * 3_600_000,
    );
    storage.sql.exec("UPDATE broadcasts SET deletion_requested=1 WHERE id=?", id);
    return { id };
  });
}
