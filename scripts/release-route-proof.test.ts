import { expect, it } from "vitest";
import { routeSnapshot, traceWorkers, verifyRouteSnapshot } from "./release-route-proof";

it("compares protected DNS, worker domains and simulated routing with the pre-wildcard baseline", async () => {
  const dns = [{ id: "1", name: "app.korzina.app", type: "CNAME", content: "old", proxied: true }];
  const domains = [{ hostname: "app.korzina.app", service: "lavka-platform" }];
  const trace = async (_host: string) => ["lavka-platform"];
  const before = await routeSnapshot(dns, domains, trace);
  await expect(verifyRouteSnapshot(before, dns, domains, trace)).resolves.toBeUndefined();
  await expect(verifyRouteSnapshot(before, [{ ...dns[0], content: "changed" }], domains, trace)).rejects.toThrow();
  await expect(verifyRouteSnapshot(before, dns, domains, async () => ["korzina-stable"])).rejects.toThrow();
  expect(traceWorkers({ trace: [{ type: "user_worker", matched: true, step_name: "lavka-platform" }] })).toEqual([
    "lavka-platform",
  ]);
  expect(() => traceWorkers({ trace: [{ type: "user_worker", matched: true }] })).toThrow();
});
