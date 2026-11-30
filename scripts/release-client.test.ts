import { expect, it } from "vitest";
import { CloudflareHttpError, CloudflareReleaseClient } from "./release-client";

const account = "1".repeat(32);
const db = "11111111-1111-4111-8111-111111111111";
it("sends parameterized queries to the selected stable D1 and rejects unsuccessful responses", async () => {
  const calls: Array<{ url: string; body: unknown }> = [];
  const client = new CloudflareReleaseClient(account, "token", async (input, init) => {
    calls.push({ url: String(input), body: JSON.parse(String(init?.body)) });
    return Response.json({ success: true, result: [{ success: true, results: [{ id: 1 }] }] });
  });
  expect(await client.query(db, "SELECT ? AS id", ["value"])).toEqual([{ id: 1 }]);
  expect(calls).toEqual([
    {
      url: `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${db}/query`,
      body: { sql: "SELECT ? AS id", params: ["value"] },
    },
  ]);
  const failed = new CloudflareReleaseClient(account, "token", async () =>
    Response.json({ success: false, errors: [{ message: "failure" }] }),
  );
  await expect(failed.query(db, "SELECT 1")).rejects.toThrow();
});

it("rejects incomplete inventories instead of trusting the first page", async () => {
  const client = new CloudflareReleaseClient(account, "token", async () =>
    Response.json({ success: true, result: [], result_info: { total_pages: 2 } }),
  );
  await expect(client.zoneList("a".repeat(32), "dns_records?per_page=100")).rejects.toThrow();
  const noTotalPages = new CloudflareReleaseClient(account, "token", async () =>
    Response.json({ success: true, result: [{ id: 1 }], result_info: { total_count: 2, count: 1, per_page: 100 } }),
  );
  await expect(noTotalPages.accountList("workers/domains?per_page=100")).rejects.toThrow();
});

it("deletes only the explicitly identified route in the configured zone", async () => {
  let call: { url: string; method: string | undefined } | undefined;
  const client = new CloudflareReleaseClient(account, "token", async (url, init) => {
    call = { url: String(url), method: init?.method };
    return Response.json({ success: true, result: { id: "route-id" } });
  });
  await client.zoneWrite("a".repeat(32), "workers/routes/route-id", "DELETE");
  expect(call).toEqual({
    url: `https://api.cloudflare.com/client/v4/zones/${"a".repeat(32)}/workers/routes/route-id`,
    method: "DELETE",
  });
});

it("identifies a denied Builds request without logging credentials or reflected API messages", async () => {
  const token = "cfat_private-credential-canary";
  const reflected = "private-response-canary";
  let calls = 0;
  const client = new CloudflareReleaseClient(account, token, async () => {
    calls++;
    return Response.json(
      { success: false, errors: [{ code: 10000, message: `${token} ${reflected}` }], result: null },
      { status: 401 },
    );
  });
  const error = await client.request(`builds/workers/worker-id/triggers?secret=${reflected}`).catch((e) => e);
  expect(error).toBeInstanceOf(CloudflareHttpError);
  if (!(error instanceof CloudflareHttpError)) throw error;
  expect(error.status).toBe(401);
  expect(error.message).toContain(`GET /accounts/${account}/builds/workers/worker-id/triggers`);
  expect(error.message).toContain("10000");
  expect(error.message).toContain("account-owned");
  expect(error.message).not.toContain(token);
  expect(error.message).not.toContain(reflected);
  expect(error.message).not.toContain("secret=");
  expect(calls).toBe(1);
});

it.each([
  { body: "private-html-canary", status: 502 },
  { body: JSON.stringify({ errors: "private-errors-canary" }), status: 403 },
])("preserves HTTP $status when the error body is not a valid Cloudflare envelope", async ({ body, status }) => {
  const client = new CloudflareReleaseClient(
    account,
    "legacy-credential-canary",
    async () => new Response(body, { status }),
  );
  const error = await client.zoneList("a".repeat(32), "dns_records").catch((e) => e);
  expect(error).toBeInstanceOf(CloudflareHttpError);
  if (!(error instanceof CloudflareHttpError)) throw error;
  expect(error.status).toBe(status);
  expect(error.message).toContain(`GET /zones/${"a".repeat(32)}/dns_records`);
  expect(error.message).not.toContain("canary");
  expect(error.message).toContain("unknown");
});

it("includes only numeric Cloudflare error codes in failed writes", async () => {
  const client = new CloudflareReleaseClient(account, "private-token-canary", async () =>
    Response.json(
      { errors: [{ code: "private-code-canary" }, { code: 10023 }, null], result: null, success: false },
      { status: 403 },
    ),
  );
  const error = await client
    .request("workers/scripts/korzina-stable/deployments", { secret: "body-canary" })
    .catch((e) => e);
  expect(error).toBeInstanceOf(CloudflareHttpError);
  if (!(error instanceof CloudflareHttpError)) throw error;
  expect(error.message).toContain(`POST /accounts/${account}/workers/scripts/korzina-stable/deployments`);
  expect(error.message).toContain("10023");
  expect(error.message).not.toContain("canary");
});
