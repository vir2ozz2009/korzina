import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { initializeRouting } from "./release-routing-initialize";
import type { RoutingRollout } from "./release-routing-rollout";
import { ReleaseState } from "./release-state";

it("initializes routes only after separate authorization and preserves the bootstrap version on repeats", async () => {
  const db = new DatabaseSync(":memory:");
  const state = new ReleaseState(async (sql, params = []) => db.prepare(sql).all(...params));
  const version = { sha: "a".repeat(40), version: "initial" };
  await state.initialize(version);
  const writes: string[] = [];
  let installed = false;
  const adapter: RoutingRollout = {
    async preflight() {
      return { complete: installed, exclusions: [] };
    },
    async verifyProtected() {},
    async addException() {
      throw new Error("unexpected exception");
    },
    async removeException() {},
    async addDns() {
      writes.push("dns");
      return "dns";
    },
    async removeDns() {},
    async addWildcard() {
      writes.push("wildcard");
      installed = true;
      return "wildcard";
    },
    async removeWildcard() {},
  };
  const deps = {
    approved: false,
    sha: version.sha,
    state,
    current: async () => version,
    adapter,
    async verifyReady() {},
    async verifyInstalled() {},
    async smokeConsole() {},
  };
  await expect(initializeRouting(deps)).rejects.toThrow();
  expect(writes).toEqual([]);
  deps.approved = true;
  await initializeRouting(deps);
  await initializeRouting(deps);
  expect(writes).toEqual(["dns", "wildcard"]);
  expect(await state.read()).toEqual({ current: version, previous: null });
  await expect(initializeRouting({ ...deps, sha: "b".repeat(40) })).rejects.toThrow();
  db.close();
});
