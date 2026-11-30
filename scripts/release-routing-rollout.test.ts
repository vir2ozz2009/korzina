import { expect, it } from "vitest";
import { installRouting, type RoutingRollout } from "./release-routing-rollout";

function fixture(failAt: string) {
  const actions: string[] = [];
  let wildcard = false;
  const adapter: RoutingRollout = {
    async preflight() {
      actions.push("preflight");
      return { complete: wildcard, exclusions: ["app/*", "admin/*"] };
    },
    async verifyProtected() {
      actions.push("verify");
      if (failAt === "wildcard" && wildcard) throw new Error("foreign changed");
    },
    async addException(pattern) {
      actions.push(`add:${pattern}`);
      return pattern;
    },
    async removeException(id) {
      actions.push(`delete:${id}`);
    },
    async addDns() {
      actions.push("dns");
      return "dns-id";
    },
    async removeDns() {
      actions.push("delete:dns");
    },
    async addWildcard() {
      actions.push("wildcard");
      wildcard = true;
      return "route-id";
    },
    async removeWildcard() {
      actions.push("delete:wildcard");
      wildcard = false;
    },
  };
  return { adapter, actions };
}
it("verifies each exception before wildcard and safely repeats an already completed setup", async () => {
  const f = fixture("never");
  await installRouting(f.adapter);
  expect(f.actions).toEqual([
    "preflight",
    "verify",
    "add:app/*",
    "verify",
    "add:admin/*",
    "verify",
    "dns",
    "verify",
    "wildcard",
    "verify",
  ]);
  await installRouting(f.adapter);
  expect(f.actions.slice(-2)).toEqual(["preflight", "verify"]);
});
it("removes only resources created by this operation when a protected service changes", async () => {
  const f = fixture("wildcard");
  await expect(installRouting(f.adapter)).rejects.toThrow("foreign changed");
  expect(f.actions.slice(-5)).toEqual(["delete:wildcard", "delete:dns", "delete:admin/*", "delete:app/*", "verify"]);
});
it("does not remove protecting exceptions if the wildcard create response is uncertain", async () => {
  const f = fixture("never");
  f.adapter.addWildcard = async () => {
    throw new Error("timeout");
  };
  await expect(installRouting(f.adapter)).rejects.toThrow("timeout");
  expect(f.actions.some((action) => action.startsWith("delete:"))).toBe(false);
});
it("stops rollback if wildcard removal is not confirmed", async () => {
  const f = fixture("wildcard");
  f.adapter.removeWildcard = async () => {
    f.actions.push("delete:wildcard");
    throw new Error("timeout");
  };
  await expect(installRouting(f.adapter)).rejects.toThrow("возврат не подтверждён");
  expect(f.actions.at(-1)).toBe("delete:wildcard");
});
