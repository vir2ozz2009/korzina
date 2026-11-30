import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { reconcileRelease } from "./release-reconcile";
import { ReleaseState } from "./release-state";

const a = { sha: "a".repeat(40), version: "a1" };
const b = { sha: "b".repeat(40), version: "b1" };
it.each([a, b])(
  "reconciles only the observed pending version after smoke without deploying or losing orders ($version)",
  async (active) => {
    const db = new DatabaseSync(":memory:");
    const state = new ReleaseState(async (sql, params = []) => db.prepare(sql).all(...params));
    await state.initialize(a);
    await state.begin(a, b);
    db.exec("CREATE TABLE orders(id INTEGER PRIMARY KEY); INSERT INTO orders VALUES(1),(2)");
    const d = { state, fromSha: a.sha, targetSha: b.sha, current: async () => active, async smoke() {} };
    await expect(reconcileRelease({ ...d, targetSha: "c".repeat(40) })).rejects.toThrow();
    await expect(
      reconcileRelease({
        ...d,
        async smoke() {
          throw new Error("not ready");
        },
      }),
    ).rejects.toThrow("not ready");
    await expect(state.read()).rejects.toThrow("незаверш");
    await reconcileRelease(d);
    await reconcileRelease(d);
    expect((await state.read()).current).toEqual(active);
    expect(db.prepare("SELECT count(*) AS count FROM orders").get()).toEqual({ count: 2 });
    db.close();
  },
);
it("keeps pending state when the active version changes during verification", async () => {
  const db = new DatabaseSync(":memory:");
  const state = new ReleaseState(async (sql, params = []) => db.prepare(sql).all(...params));
  await state.initialize(a);
  await state.begin(a, b);
  let calls = 0;
  await expect(
    reconcileRelease({
      state,
      fromSha: a.sha,
      targetSha: b.sha,
      current: async () => (++calls === 1 ? b : a),
      async smoke() {},
    }),
  ).rejects.toThrow();
  await expect(state.read()).rejects.toThrow("незаверш");
  db.close();
});
