import { expect, it } from "vitest";
import { CloudflareReleaseClient } from "./release-client";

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
