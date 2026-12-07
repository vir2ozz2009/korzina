import { expect, it } from "vitest";
import { getAuth, postAuth } from "../../testing/auth";
import { signIn, snapshot } from "../../testing/orders";
import { catalogSql } from "../catalog/testing";
import {
  buyer,
  buyerPath,
  json,
  key,
  order,
  own,
  publicPage,
  save,
  saveInput,
  seed,
  setupReviews,
  write,
} from "./testing";

setupReviews();
it("О-01/06: author, completed and final received composition are checked, payment/refund is irrelevant", async () => {
  for (const status of ["placed", "cancelled"]) {
    await catalogSql("UPDATE orders SET status=? WHERE number=?", status, order);
    expect((await save()).status).toBe(409);
  }
  await catalogSql("UPDATE orders SET status='completed' WHERE number=?", order);
  const stranger = await signIn("+84912345678");
  expect((await postAuth(buyerPath, saveInput(), { ...stranger, "Idempotency-Key": key() })).status).toBe(404);
  expect((await save({ line: "removed-line" })).status).toBe(409);
  await catalogSql(
    "UPDATE orders SET snapshot=? WHERE number=?",
    JSON.stringify({
      ...snapshot,
      lines: [
        { ...snapshot.lines[0], lineId: "replacement", variantId: "sku-02", productId: "product-02", name: "Молоко" },
      ],
    }),
    order,
  );
  expect((await save()).status).toBe(409);
  await json(await save({ line: "replacement" }));
  expect((await own()).items[0]).toMatchObject({ productId: "product-02", name: "Молоко" });
  await catalogSql(
    "UPDATE orders SET fulfillment_state=? WHERE number=?",
    JSON.stringify({ finance: { returnedMinor: 49000 } }),
    order,
  );
  await json(await save({ line: "replacement", expectedVersion: 0, stars: 2 }));
  expect((await own()).items[0].stars).toBe(2);
});
it("О-02/03: one vote across orders/packs; concurrent first writes conflict; opening never updates pack", async () => {
  const results = await Promise.all([save(), save({ stars: 3 })]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  let row = (await own()).items[0];
  const [second] = await catalogSql(
    "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES(?,?,'completed','unpaid',?) RETURNING number",
    buyer.subject,
    Date.now(),
    JSON.stringify({ ...snapshot, lines: [{ ...snapshot.lines[0], unit: "1 кг" }] }),
  );
  await json(await save({ order: Number(second.number), stars: 3, expectedVersion: row.version }));
  row = (await own()).items[0];
  expect(row.pack).toBe("1 кг");
  expect((await publicPage()).rating).toEqual({ enabled: true, count: 1, average: 3 });
  expect((await own()).items[0].pack).toBe("1 кг");
  const date = row.buyerUpdatedAt;
  await json(await save({ order: Number(second.number), stars: 3, expectedVersion: row.version }));
  expect((await own()).items[0].buyerUpdatedAt).toBe(date);
});
it("О-03: half-up average across all ratings and delete removes the vote", async () => {
  for (let i = 0; i < 11; i++) await seed(`test:${i}`, 5);
  const row = await write({ stars: 3 });
  expect((await publicPage()).rating).toEqual({ enabled: true, count: 12, average: 4.8 });
  const updated = await write({ stars: 5, expectedVersion: row.version });
  expect((await publicPage()).rating).toMatchObject({ average: 5 });
  await json(
    await postAuth(
      buyerPath,
      { action: "delete", id: updated.id, expectedVersion: updated.version },
      { ...buyer, "Idempotency-Key": key() },
    ),
  );
  expect((await publicPage()).rating).toEqual({ enabled: true, count: 11, average: 5 });
  await catalogSql("DELETE FROM product_reviews");
  expect((await publicPage()).rating).toEqual({ enabled: true, count: 0, average: null });
  await json(await save());
});
it("О-11: product removal and disabled reviews retain author history; delete remains allowed", async () => {
  const row = await write();
  await catalogSql("UPDATE products SET visible=0 WHERE id='product-01'");
  await catalogSql("UPDATE review_state SET enabled=0 WHERE id=1");
  expect((await own()).items[0]).toMatchObject({
    name: "Томаты",
    pack: "500 г",
    publicationStatus: "Отзывы выключены магазином",
  });
  expect((await getAuth("/api/reviews/public/product-01?shop=lavka")).status).toBe(404);
  expect((await save({ expectedVersion: row.version, stars: 3 })).status).toBe(409);
  await json(
    await postAuth(
      buyerPath,
      { action: "delete", id: row.id, expectedVersion: row.version },
      { ...buyer, "Idempotency-Key": key() },
    ),
  );
  expect((await own()).items).toEqual([]);
});
it("О-13: Unicode text boundaries, spaces and integer stars are validated", async () => {
  for (const stars of [0, 6, 1.5]) expect((await save({ stars })).status).toBe(400);
  for (const n of [0, 1799, 1800, 2000]) {
    const current = (await own()).items[0];
    await json(await save({ comment: "😀".repeat(n), expectedVersion: current?.version ?? null }));
    expect((await own()).items[0].comment).toBe("😀".repeat(n));
  }
  const row = (await own()).items[0];
  expect((await save({ comment: "😀".repeat(2001), expectedVersion: row.version })).status).toBe(400);
  await json(await save({ comment: "  ", expectedVersion: row.version }));
  expect((await own()).items[0].comment).toBe("");
});
