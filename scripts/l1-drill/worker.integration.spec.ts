import { env, exports } from "cloudflare:workers";
import { expect, it, vi } from "vitest";

it("isolates two training shops, prevents repeated setup and measures 100 parallel catalog reads", async () => {
  const outbound = vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
    throw new Error("unexpected outbound request");
  });
  const auth = { Authorization: "Bearer local-l1-token" };
  const request = (path: string, method = "GET", headers: Record<string, string> = auth) =>
    exports.default.fetch(new Request(`https://training.invalid${path}`, { method, headers }));
  expect((await request("/auth-check", "GET", {})).status).toBe(404);
  const probe = await request("/auth-check");
  expect(probe.status).toBe(200);
  expect(await probe.json()).toEqual({ ok: true, kind: "l1-auth-check" });
  expect((await request("/setup", "POST", {})).status).toBe(404);
  expect((await request("/setup", "POST")).status).toBe(200);
  expect((await request("/setup", "POST")).status).toBe(409);
  expect((await request("/catalog?shop=other")).status).toBe(404);
  for (const shop of ["a", "b"]) expect((await request(`/catalog?shop=${shop}`)).status).toBe(200);
  const responses = await Promise.all(
    Array.from({ length: 100 }, (_, index) => request(`/catalog?shop=${index < 50 ? "a" : "b"}`)),
  );
  expect(responses.every((r) => r.status === 200)).toBe(true);
  for (const response of responses) {
    const metric = JSON.parse(response.headers.get("x-korzina-sql") ?? "null");
    expect(metric.sql).toBeLessThanOrEqual(2);
    expect(metric.rowsRead).toBeLessThanOrEqual(2);
    expect(metric.rowsWritten).toBe(0);
    expect((await response.json<{ items: unknown[] }>()).items.length).toBe(1);
  }
  const shop = exports.Shop.get(exports.Shop.idFromName("l1-training-a"));
  const wrong = encodeURIComponent(
    JSON.stringify({ id: "l1-training-b", slug: "test", name: "Test", status: "active", plan: "base", createdAt: 0 }),
  );
  const forbidden = await shop.fetch(
    new Request("https://internal/api/catalog/live?ids=sku-01", { headers: { "x-korzina-shop": wrong } }),
  );
  expect(forbidden.status).toBe(403);
  expect(env.APP_ENV).toBe("l1-drill");
  expect(outbound).not.toHaveBeenCalled();
  outbound.mockRestore();
});
