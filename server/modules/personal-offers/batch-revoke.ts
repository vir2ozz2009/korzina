import { ApiError } from "../../../src/shared/errors";
import { revokePersonalOffer } from "./revoke";

export function createBatchRevocation(storage: DurableObjectStorage, batchId: string) {
  if (!storage.sql.exec("SELECT 1 FROM personal_issue_batches WHERE id=?", batchId).toArray().length)
    throw new ApiError("NOT_FOUND", "Партия не найдена");
  const id = crypto.randomUUID();
  storage.sql.exec(
    "INSERT INTO personal_batch_revocations(id,batch_id,created_at) VALUES(?,?,?)",
    id,
    batchId,
    Date.now(),
  );
  storage.sql.exec(
    `INSERT INTO personal_batch_revoke_items(revocation_id,offer_id,expected_revision,state)
    SELECT ?,p.id,p.revision,'pending' FROM personal_issue_batch_items b JOIN promo_offers p ON p.id=b.offer_id WHERE b.batch_id=? AND b.state='issued'`,
    id,
    batchId,
  );
  return id;
}
export function processBatchRevocation(storage: DurableObjectStorage, id: string, actor: string, zone?: string) {
  if (!storage.sql.exec("SELECT 1 FROM personal_batch_revocations WHERE id=?", id).toArray().length)
    throw new ApiError("NOT_FOUND", "Отзыв не найден");
  const rows = storage.sql
    .exec<{ id: string; revision: number }>(
      "SELECT offer_id AS id,expected_revision AS revision FROM personal_batch_revoke_items WHERE revocation_id=? AND state='pending' ORDER BY offer_id LIMIT 50",
      id,
    )
    .toArray();
  for (const row of rows) {
    try {
      storage.transactionSync(() => {
        revokePersonalOffer(storage, row.id, row.revision, actor, zone);
        storage.sql.exec(
          "UPDATE personal_batch_revoke_items SET state='revoked' WHERE revocation_id=? AND offer_id=? AND state='pending'",
          id,
          row.id,
        );
      });
    } catch (error) {
      storage.sql.exec(
        "UPDATE personal_batch_revoke_items SET state='failed',error=? WHERE revocation_id=? AND offer_id=? AND state='pending'",
        error instanceof ApiError ? error.message : "Не удалось отозвать",
        id,
        row.id,
      );
    }
  }
  const counts = storage.sql
    .exec<{ state: string; count: number }>(
      "SELECT state,COUNT(*) AS count FROM personal_batch_revoke_items WHERE revocation_id=? GROUP BY state",
      id,
    )
    .toArray();
  const count = (state: string) => counts.find((row) => row.state === state)?.count ?? 0;
  const errors = storage.sql
    .exec<{ offerId: string; error: string }>(
      "SELECT offer_id AS offerId,error FROM personal_batch_revoke_items WHERE revocation_id=? AND state='failed' ORDER BY offer_id LIMIT 50",
      id,
    )
    .toArray();
  return { id, revoked: count("revoked"), failed: count("failed"), pending: count("pending"), errors };
}
export function batchRevocationItems(storage: DurableObjectStorage, id: string, after?: string) {
  if (!storage.sql.exec("SELECT 1 FROM personal_batch_revocations WHERE id=?", id).toArray().length)
    throw new ApiError("NOT_FOUND", "Отзыв не найден");
  const rows = storage.sql
    .exec<{ offerId: string; state: string; error: string | null }>(
      "SELECT offer_id AS offerId,state,error FROM personal_batch_revoke_items WHERE revocation_id=? AND (? IS NULL OR offer_id>?) ORDER BY offer_id LIMIT 51",
      id,
      after ?? null,
      after ?? null,
    )
    .toArray();
  return { items: rows.slice(0, 50), nextCursor: rows.length > 50 ? rows[49].offerId : null };
}
