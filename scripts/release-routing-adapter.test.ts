import { expect, it } from "vitest";
import { CloudflareReleaseClient } from "./release-client";
import { cloudflareRouting } from "./release-routing-adapter";
import { installRouting } from "./release-routing-rollout";

const zone = "a".repeat(32);
type Record = {
  id: string;
  pattern?: string;
  script?: string | null;
  name?: string;
  type?: string;
  content?: string;
  proxied?: boolean;
};
function fixture() {
  const routes: Record[] = [];
  const dns: Record[] = [{ id: "existing", name: "app.korzina.app", type: "CNAME", content: "old", proxied: true }];
  const domains = [{ hostname: "console.korzina.app", service: "korzina-stable" }];
  const writes: string[] = [];
  let changed = false;
  let uncertain = false;
  const client = new CloudflareReleaseClient("b".repeat(32), "test", async (input, init) => {
    const path = new URL(String(input)).pathname;
    const list = path.includes("dns_records") ? dns : routes;
    if (init?.method === "POST") {
      const body = JSON.parse(String(init.body));
      const id = String(writes.length + 1);
      writes.push(`add:${body.pattern ?? body.name}`);
      list.push({ id, ...body });
      if (body.pattern === "*.korzina.app/*" && uncertain) throw new Error("lost response");
      return Response.json({ success: true, result: { id } });
    }
    if (init?.method === "DELETE") {
      const id = path.split("/").at(-1);
      const index = list.findIndex((r) => r.id === id);
      if (index < 0) throw new Error("wrong delete");
      writes.push(`delete:${list[index].pattern ?? list[index].name}`);
      list.splice(index, 1);
      return Response.json({ success: true, result: { id } });
    }
    throw new Error(`unexpected ${path}`);
  });
  const adapter = cloudflareRouting({
    client,
    zone,
    async inventory() {
      return [dns, routes, domains];
    },
    async verifyProtected() {
      if (changed && routes.some((r) => r.pattern === "*.korzina.app/*")) throw new Error("protected changed");
    },
  });
  return {
    adapter,
    writes,
    dns,
    routes,
    domains,
    change: () => {
      changed = true;
    },
    uncertain: () => {
      uncertain = true;
    },
  };
}
it("installs exceptions and console before wildcard; a repeated initialization makes no writes", async () => {
  const f = fixture();
  await installRouting(f.adapter);
  const wildcard = f.writes.indexOf("add:*.korzina.app/*");
  expect(f.writes.indexOf("add:app.korzina.app/*")).toBeLessThan(wildcard);
  expect(f.writes.indexOf("add:*.demo.korzina.app/*")).toBeLessThan(wildcard);
  expect(f.writes.indexOf("add:console.korzina.app/*")).toBeLessThan(wildcard);
  expect(f.writes.at(-1)).toBe("add:*.korzina.app/*");
  const writes = [...f.writes];
  await installRouting(f.adapter);
  expect(f.writes).toEqual(writes);
});
it("refuses an occupied wildcard or unaccounted route before writing", async () => {
  const f = fixture();
  f.routes.push({ id: "foreign", pattern: "*.korzina.app/*", script: "foreign" });
  await expect(installRouting(f.adapter)).rejects.toThrow();
  expect(f.writes).toEqual([]);
});
it("preserves existing exact routes and DNS when a protected service changes after wildcard", async () => {
  const f = fixture();
  f.routes.push({ id: "old-route", pattern: "app.korzina.app/*", script: "lavka-platform" });
  f.change();
  await expect(installRouting(f.adapter)).rejects.toThrow("protected changed");
  expect(f.routes).toEqual([{ id: "old-route", pattern: "app.korzina.app/*", script: "lavka-platform" }]);
  expect(f.dns).toEqual([{ id: "existing", name: "app.korzina.app", type: "CNAME", content: "old", proxied: true }]);
  expect(f.writes.find((w) => w.startsWith("delete:"))).toBe("delete:*.korzina.app/*");
});
it("keeps exceptions after an uncertain create and resumes without duplicate DNS or routes", async () => {
  const f = fixture();
  f.uncertain();
  await expect(installRouting(f.adapter)).rejects.toThrow("lost response");
  expect(f.writes.some((w) => w.startsWith("delete:"))).toBe(false);
  await installRouting(f.adapter);
  expect(f.routes.filter((r) => r.pattern === "*.korzina.app/*")).toHaveLength(1);
  expect(f.dns.filter((r) => r.name === "*.korzina.app")).toHaveLength(1);
});
