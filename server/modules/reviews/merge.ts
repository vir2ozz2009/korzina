// Runs inside the existing identity merge transaction; totals triggers maintain one vote.
export function mergeReviews(storage: DurableObjectStorage, guest: string, account: string) {
  storage.sql.exec(
    `UPDATE product_reviews SET hidden=1,version=version+1 WHERE customer IN (?,?) AND product_id IN
 (SELECT g.product_id FROM product_reviews g JOIN product_reviews a ON a.product_id=g.product_id
 WHERE g.customer=? AND a.customer=? AND (g.hidden=1 OR a.hidden=1)) AND hidden=0`,
    guest,
    account,
    guest,
    account,
  );
  storage.sql.exec(
    `DELETE FROM product_reviews WHERE customer=? AND product_id IN
 (SELECT g.product_id FROM product_reviews g JOIN product_reviews a ON a.product_id=g.product_id
 WHERE g.customer=? AND a.customer=? AND g.buyer_updated_at>a.buyer_updated_at)`,
    account,
    guest,
    account,
  );
  storage.sql.exec(
    `DELETE FROM product_reviews WHERE customer=? AND product_id IN
 (SELECT product_id FROM product_reviews WHERE customer=?)`,
    guest,
    account,
  );
  storage.sql.exec("UPDATE product_reviews SET customer=?,version=version+1 WHERE customer=?", account, guest);
}
