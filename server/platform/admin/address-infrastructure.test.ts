import { afterEach, expect, it, vi } from "vitest";
import { infrastructureAddressAvailable } from "./address-infrastructure";

afterEach(() => vi.unstubAllGlobals());
it("занятые DNS и точные маршруты исключают адрес магазина", async () => {
  const mock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/dns_records"))
      return Response.json({ success: true, result: [{ name: "taken.korzina.app" }] });
    if (url.pathname.endsWith("/domains")) return Response.json({ success: true, result: [] });
    return Response.json({ success: true, result: [] });
  });
  vi.stubGlobal("fetch", mock);
  expect(await infrastructureAddressAvailable("taken", "read-token")).toBe(false);
});
it("свободный адрес допускается только при доступных полных ответах Cloudflare", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      return Response.json({
        success: true,
        result: url.pathname.endsWith("/routes") ? [{ pattern: "*.korzina.app/*", script: "korzina-stable" }] : [],
      });
    }),
  );
  expect(await infrastructureAddressAvailable("fresh", "read-token")).toBe(true);
  vi.mocked(fetch).mockResolvedValueOnce(new Response("error", { status: 503 }));
  await expect(infrastructureAddressAvailable("fresh", "read-token")).rejects.toThrow();
});

it("отклоняет занятый Custom Domain и перекрывающий маршрут", async () => {
  let route = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input)).pathname;
      const result =
        path.endsWith("/domains") && !route
          ? [{ hostname: "fresh.korzina.app" }]
          : path.endsWith("/routes") && route
            ? [{ pattern: "fresh.korzina.app/*", script: "another" }]
            : [];
      return Response.json({ success: true, result });
    }),
  );
  expect(await infrastructureAddressAvailable("fresh", "token")).toBe(false);
  route = true;
  expect(await infrastructureAddressAvailable("fresh", "token")).toBe(false);
});
