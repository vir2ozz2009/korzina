const pending = new Map<string, string>();
export function rememberBatchResult(href: string, batchId: string) {
  pending.set(href, batchId);
}
export function peekBatchResult(href: string) {
  return pending.get(href);
}
export function takeBatchResult(href: string) {
  const batchId = pending.get(href);
  pending.delete(href);
  return batchId;
}
