import { expect, it, vi } from "vitest";
import { CloudflareReleaseClient } from "./release-client";
import { releaseChecks } from "./release-live-checks";

it("smoke accepts a prepared draft without opening sales and verifies its actual shop identity", async () => {
  const release = { sha: "a".repeat(40), version: "v1" };
  const client = new CloudflareReleaseClient("a".repeat(32), "test", async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    expect(body.params).toEqual(["smoke-draft"]);
    return Response.json({
      success: true,
      result: [{ success: true, results: [{ id: "draft-id", status: "draft" }] }],
    });
  });
  vi.stubEnv("RELEASE_SMOKE_SHOP", "smoke-draft");
  let healthId = "draft-id";
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname === "/api/platform/address-health")
      return Response.json({ id: healthId, environment: "production" });
    if (url.pathname === "/api/shop") return Response.json({ error: { code: "SHOP_NOT_FOUND" } }, { status: 404 });
    if (url.pathname === "/assets/app.js")
      return new Response("export {}", { headers: { "content-type": "application/javascript" } });
    return new Response(
      `<meta name="build-revision" content="${release.sha}"><script type="module" src="/assets/app.js"></script>`,
    );
  });
  try {
    const checks = releaseChecks(client, {
      platform: "11111111-1111-4111-8111-111111111111",
      restore: "22222222-2222-4222-8222-222222222222",
    });
    await expect(checks.smokeOnce(release)).resolves.toBeUndefined();
    healthId = "other-shop";
    await expect(checks.smokeOnce(release)).rejects.toThrow();
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
