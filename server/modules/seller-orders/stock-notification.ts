// A zero crossing shares the catalog availability write in checkout. Expand its durable identity outside that hot path.
export function expandStockNotices(storage: DurableObjectStorage) {
  const products = storage.sql
    .exec<{ id: string; stock_notices: string }>(
      "SELECT id,stock_notices FROM products WHERE stock_notices IS NOT NULL LIMIT 20",
    )
    .toArray();
  storage.transactionSync(() => {
    for (const product of products) {
      const notices = JSON.parse(product.stock_notices) as Record<
        string,
        { id: string; at: number; variant: string; revision: number }
      >;
      for (const [variant, notice] of Object.entries(notices))
        storage.sql.exec(
          "INSERT OR IGNORE INTO workday_notice(id,kind,product_id,variant_id,variant,remaining,created_at,expires_at,revision) SELECT ?,'stock',?,?,?,0,?,?,? WHERE NOT EXISTS(SELECT 1 FROM workday_notice WHERE id=?)",
          notice.id,
          product.id,
          variant,
          notice.variant,
          notice.at,
          notice.at + 86400000,
          notice.revision,
          `stock-zero:${variant}:${notice.revision}`,
        );
      storage.sql.exec("UPDATE products SET stock_notices=NULL WHERE id=?", product.id);
    }
  });
  return products.length === 20;
}
