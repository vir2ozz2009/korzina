import { expect, it } from "vitest";
import { promote, type ReleaseAdapter, rollback } from "./release-control";

const a = { sha: "a".repeat(40), version: "version-a" };
const b = { sha: "b".repeat(40), version: "version-b" };
function setup() {
  let current = a;
  let busy = false;
  let failSmoke = false;
  let failDeploy = false;
  let staleDeploy = false;
  let migrations = 0;
  let builds = 0;
  let stablePrevious = a;
  let pending = false;
  const transitions: string[] = [];
  const adapter: ReleaseAdapter = {
    async withLock(fn) {
      if (busy) throw new Error("busy");
      busy = true;
      try {
        return await fn();
      } finally {
        busy = false;
      }
    },
    async assertApproval(sha, run) {
      if (sha !== b.sha || run !== 42) throw new Error("not approved");
    },
    async current() {
      return current;
    },
    async previous() {
      return stablePrevious;
    },
    async assertCompatible() {},
    async prepare(sha) {
      builds++;
      return { sha, version: b.version };
    },
    async migrate() {
      migrations++;
    },
    async deploy(release) {
      if (failDeploy) throw new Error("deploy timeout");
      if (staleDeploy) return;
      current = release;
    },
    async confirm(release) {
      if (current.version !== release.version) throw new Error("not visible");
    },
    async smoke(release) {
      if (failSmoke && release.sha === b.sha) throw new Error("smoke failed");
    },
    async begin() {
      if (pending) throw new Error("pending");
      pending = true;
      transitions.push("begin");
    },
    async complete(from) {
      stablePrevious = from;
      pending = false;
      transitions.push("complete");
    },
    async abort() {
      pending = false;
      transitions.push("abort");
    },
  };
  return {
    adapter,
    state: () => ({ current, migrations, builds, transitions }),
    fail: () => {
      failSmoke = true;
    },
    failDeploy: () => {
      failDeploy = true;
    },
    stale: () => {
      staleDeploy = true;
    },
  };
}
it("promotes the approved revision even when demo has changed and repeats without deploying or migrating again", async () => {
  const f = setup();
  await promote(f.adapter, b.sha, 42);
  await promote(f.adapter, b.sha, 42);
  expect(f.state()).toEqual({ current: b, migrations: 1, builds: 1, transitions: ["begin", "complete"] });
});
it("leaves a transition pending when the deployment response is ambiguous", async () => {
  const f = setup();
  f.failDeploy();
  await expect(promote(f.adapter, b.sha, 42)).rejects.toThrow("неизвест");
  expect(f.state().transitions).toEqual(["begin"]);
});
it("does not clear the transition when the successful deploy is not yet visible", async () => {
  const f = setup();
  f.stale();
  await expect(promote(f.adapter, b.sha, 42)).rejects.toThrow();
  expect(f.state().transitions).toEqual(["begin"]);
});
it("does not deploy on invalid approval and restores A when B fails its smoke", async () => {
  const f = setup();
  await expect(promote(f.adapter, b.sha, 43)).rejects.toThrow("not approved");
  expect(f.state().current).toEqual(a);
  await expect(rollback(f.adapter, b.sha, a.sha)).rejects.toThrow();
  f.fail();
  await expect(promote(f.adapter, b.sha, 42)).rejects.toThrow("smoke failed");
  expect(f.state().current).toEqual(a);
  await expect(rollback(f.adapter, b.sha, a.sha)).rejects.toThrow();
  expect(f.state().transitions).toEqual(["begin", "abort"]);
});
it("serializes overlapping actions and returns to the actual previous version", async () => {
  const f = setup();
  const one = promote(f.adapter, b.sha, 42);
  await expect(promote(f.adapter, b.sha, 42)).rejects.toThrow("busy");
  await one;
  await rollback(f.adapter, b.sha, a.sha);
  await rollback(f.adapter, b.sha, a.sha);
  expect(f.state().current).toEqual(a);
  expect(f.state().transitions).toEqual(["begin", "complete", "begin", "complete"]);
});
