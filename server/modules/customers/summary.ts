import type { CustomerSummary } from "../../../src/shared/contracts/customer";

export function customerSummaryForSubject(
  storage: DurableObjectStorage,
  subject: string,
  money: boolean,
  currency: string,
): CustomerSummary {
  const counts = storage.sql
    .exec<{
      total: number;
      active: number;
      completed: number;
      last: number | null;
      incomplete: number;
    }>(
      `SELECT COUNT(*) AS total,
    COUNT(*) FILTER (WHERE o.status IN ('placed','accepted','ready','handed')) AS active,
    COUNT(*) FILTER (WHERE o.status='completed') AS completed,
    MAX(CASE WHEN o.status='completed' THEN s.completed_at END) AS last,
    COUNT(*) FILTER (WHERE o.status='completed' AND (s.number IS NULL OR s.incomplete<>0 OR s.completed_at IS NULL OR s.currency<>?)) AS incomplete
    FROM orders o LEFT JOIN sales_orders s ON s.number=o.number WHERE o.customer=?`,
      currency,
      subject,
    )
    .one();
  const revision = storage.sql
    .exec<{ rev: string }>(
      "SELECT COALESCE((SELECT value FROM settings WHERE key='seller_orders_revision'),'0') AS rev",
    )
    .one().rev;
  const summary: CustomerSummary = {
    revision,
    totalOrders: counts.total,
    inProgress: counts.active,
    completed: counts.completed,
    lastCompletedAt: counts.last === null ? null : new Date(counts.last).toISOString(),
    historyComplete: counts.incomplete === 0,
  };
  if (money) {
    const sums = storage.sql
      .exec<{ total: number; positive: number }>(
        `SELECT COALESCE(SUM(s.revenue_minor),0) AS total,
      COUNT(*) FILTER (WHERE s.revenue_minor>0) AS positive FROM orders o JOIN sales_orders s ON s.number=o.number
      WHERE o.customer=? AND o.status='completed' AND s.currency=?`,
        subject,
        currency,
      )
      .one();
    summary.money = {
      purchasesMinor: sums.total,
      averageMinor: sums.positive ? Math.round(sums.total / sums.positive) : null,
      currency,
    };
  }
  return summary;
}
