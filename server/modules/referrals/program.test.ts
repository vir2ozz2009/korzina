import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { catalogSql } from "../catalog/testing";
import { buyer, fixture, get, sellerPath, shop } from "./testing";

it("R01/02/12/16: program roles, strict minor, version, replay and revocation", async () => {
  const { owner, token } = await fixture();
  const manager = await sellerFixture(shop, "employee", ["payments"]);
  expect((await getAuth(sellerPath, manager.headers)).status).toBe(403);
  const foreign = await sellerFixture("korzina-demo-test2");
  expect((await getAuth(sellerPath, foreign.headers)).status).toBe(403);
  for (const value of [0, -1, 1.5, 1_000_000_001, "1e2"]) {
    expect(
      (
        await postAuth(
          sellerPath,
          { action: "save", expectedVersion: 1, terms: { discountMinor: value, rewardMinor: 1 } },
          owner.headers,
        )
      ).status,
    ).toBe(400);
  }
  await env.PLATFORM.prepare(
    "UPDATE memberships SET team_role='manager',permissions='[]' WHERE shop_id=? AND account_id=?",
  )
    .bind(shop, manager.accountId)
    .run();
  const page = await (await getAuth(sellerPath, manager.headers)).json<{ summary: object }>();
  expect(page.summary).toEqual({ invited: 0, purchases: 0, rewards: 0 });
  const input = { action: "save", expectedVersion: 1, terms: { discountMinor: 10050, rewardMinor: 100 } },
    key = crypto.randomUUID(),
    headers = { ...manager.headers, "Idempotency-Key": key };
  const saved = await postAuth(sellerPath, input, headers);
  expect(saved.status).toBe(200);
  expect(await saved.json()).toMatchObject({ version: 2, terms: input.terms });
  expect((await postAuth(sellerPath, input, headers)).status).toBe(200);
  expect((await postAuth(sellerPath, input, owner.headers)).status).toBe(409);
  expect(
    (await postAuth(sellerPath, { ...input, terms: { discountMinor: 12, rewardMinor: 12 } }, headers)).status,
  ).toBe(409);
  expect(await (await get(`/terms/${token}`)).json()).toMatchObject({ program: { version: 2, terms: input.terms } });
  expect((await getAuth(`/api/referrals/terms/${token}?shop=test2`)).status).toBe(404);
  await env.PLATFORM.prepare("UPDATE memberships SET revoked_at=1 WHERE shop_id=? AND account_id=?")
    .bind(shop, manager.accountId)
    .run();
  expect((await postAuth(sellerPath, input, headers)).status).toBe(403);
  expect((await postAuth("/api/seller/referrals/result?store=lavka", { key }, manager.headers)).status).toBe(403);
  expect(await catalogSql("SELECT COUNT(*) AS n FROM referrals")).toEqual([{ n: 0 }]);
  const guest = await buyer(77055);
  expect((await get("", guest)).status).toBe(200);
});
