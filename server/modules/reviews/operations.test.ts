import { runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { getAuth, postAuth } from "../../testing/auth";
import { catalogSql, catalogStub } from "../catalog/testing";
import { mergeReviews } from "./merge";
import { buyer, buyerPath, json, key, own, publicPage, save, saveInput, seed, setupReviews, write } from "./testing";

setupReviews();
it("О-14: same key/body is one outcome; body mismatch, expiry, replay after delete cannot duplicate/resurrect", async () => {
  const requestKey = key();
  const first = await json<{ outcome: { id: string } }>(await save({}, requestKey));
  await json(await save({}, requestKey));
  expect((await publicPage()).rating).toMatchObject({ count: 1 });
  expect((await save({ stars: 3 }, requestKey)).status).toBe(409);
  const row = (await own()).items[0];
  await json(
    await postAuth(
      buyerPath,
      { action: "delete", id: row.id, expectedVersion: row.version },
      { ...buyer, "Idempotency-Key": key() },
    ),
  );
  const repeated = await json<{ outcome: { id: string }; current: { items: unknown[] } }>(await save({}, requestKey));
  expect(repeated.outcome.id).toBe(first.outcome.id);
  expect(repeated.current.items).toEqual([]);
  expect((await save({}, `r143.${Date.now() - 86_400_001}.${crypto.randomUUID()}`)).status).toBe(409);
  const result = await json<{ outcome: { id: string }; current: { items: unknown[] } }>(
    await postAuth("/api/reviews/result?shop=lavka", { key: requestKey, order: saveInput().order }, buyer),
  );
  expect(result.outcome.id).toBe(row.id);
  expect(result.current.items).toEqual([]);
  expect((await getAuth(buyerPath)).status).toBe(401);
});
it("О-10: merge selects latest buyer time (account wins ties), preserves winner reply and combined hidden, totals atomic", async () => {
  for (const laterGuest of [true, false]) {
    await catalogSql("DELETE FROM product_reviews");
    const guest = await seed("guest:merge", 2, "guest text", laterGuest ? 200 : 100, 1, "guest reply");
    const account = await seed("telegram:merge", 5, "account text", 100, 0, "account reply");
    await runInDurableObject(catalogStub(), (_instance, ctx) =>
      ctx.storage.transactionSync(() => mergeReviews(ctx.storage, "guest:merge", "telegram:merge")),
    );
    const rows = await catalogSql("SELECT id,customer,comment,reply,hidden FROM product_reviews");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: laterGuest ? guest : account,
      customer: "telegram:merge",
      hidden: 1,
      reply: laterGuest ? "guest reply" : "account reply",
    });
    expect((await publicPage()).rating).toMatchObject({ count: 1, average: laterGuest ? 2 : 5 });
    await runInDurableObject(catalogStub(), (_instance, ctx) =>
      ctx.storage.transactionSync(() => mergeReviews(ctx.storage, "guest:merge", "telegram:merge")),
    );
    expect((await publicPage()).rating).toMatchObject({ count: 1 });
  }
});
it("О-12: a session logout does not remove history or transfer it to an unrelated guest", async () => {
  await write();
  const before = await own();
  await catalogSql("DELETE FROM sessions WHERE subject=?", buyer.subject);
  expect((await getAuth(`${buyerPath}&order=${saveInput().order}`, buyer)).status).toBe(401);
  expect((await publicPage()).rating).toMatchObject({ count: 1 });
  expect((await catalogSql("SELECT id FROM product_reviews WHERE customer=?", buyer.subject))[0].id).toBe(
    before.items[0].id,
  );
});
