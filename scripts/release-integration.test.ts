import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { promote, type ReleaseAdapter, rollback } from "./release-control";
import { ReleaseState } from "./release-state";

const a = { sha: "a".repeat(40), version: "a1" };
const b = { sha: "b".repeat(40), version: "b1" };
it("R7/R8: migrations, order writes, rollback and concurrent promotion preserve data and serialize", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE orders(id INTEGER PRIMARY KEY, amount INTEGER NOT NULL); INSERT INTO orders VALUES(1,500)");
  const store = new ReleaseState(async (sql, params = []) => db.prepare(sql).all(...params));
  await store.initialize(a);
  let active = a;
  let migrations = 0;
  const adapter: ReleaseAdapter = {
    async withLock(fn) {
      await store.read();
      return fn();
    },
    async assertApproval(sha, run) {
      if (sha !== b.sha || run !== 42) throw new Error("approval");
    },
    async current() {
      return active;
    },
    async previous() {
      const value = (await store.read()).previous;
      if (!value) throw new Error("no previous");
      return value;
    },
    async assertCompatible() {},
    async prepare() {
      return b;
    },
    async migrate() {
      migrations++;
      db.exec("CREATE TABLE IF NOT EXISTS release_extra(id INTEGER PRIMARY KEY)");
    },
    async deploy(to) {
      active = to;
    },
    async confirm(to) {
      if (active.version !== to.version) throw new Error("wrong version");
    },
    async smoke() {},
    async begin(from, to) {
      await store.begin(from, to);
    },
    async complete(from, to) {
      await store.complete(from, to);
    },
    async abort(from, to) {
      await store.abort(from, to);
    },
  };
  const concurrent = await Promise.allSettled([promote(adapter, b.sha, 42), promote(adapter, b.sha, 42)]);
  expect(concurrent.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  expect(migrations).toBe(1);
  db.exec("INSERT INTO orders VALUES(2,900)");
  await rollback(adapter, b.sha, a.sha);
  await rollback(adapter, b.sha, a.sha);
  expect(active).toEqual(a);
  expect(db.prepare("SELECT * FROM orders ORDER BY id").all()).toEqual([
    { id: 1, amount: 500 },
    { id: 2, amount: 900 },
  ]);
  db.close();
});
