import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { ReleaseState } from "./release-state";

const a = { sha: "a".repeat(40), version: "a1" };
const b = { sha: "b".repeat(40), version: "b1" };
const c = { sha: "c".repeat(40), version: "c1" };
function setup() {
  const db = new DatabaseSync(":memory:");
  const state = new ReleaseState(async (sql, params = []) => db.prepare(sql).all(...params));
  return { db, state };
}
it("records only verified releases, keeps the previous release and rejects overlapping transitions", async () => {
  const { state, db } = setup();
  await state.initialize(a);
  await state.begin(a, b);
  await expect(state.begin(a, c)).rejects.toThrow();
  await expect(state.read()).rejects.toThrow("незаверш");
  await state.complete(a, b);
  expect(await state.read()).toEqual({ current: b, previous: a });
  await state.begin(b, c);
  await state.abort(b, c);
  expect(await state.read()).toEqual({ current: b, previous: a });
  await expect(state.begin(a, c)).rejects.toThrow();
  await expect(state.initialize(c)).rejects.toThrow();
  db.close();
});
