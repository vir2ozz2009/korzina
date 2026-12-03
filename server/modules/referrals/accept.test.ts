import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { getAuth, postAuth } from "../../testing/auth";
import { catalogSql } from "../catalog/testing";
import { accept, buyer, fixture, get, sellerPath, shop } from "./testing";

it("R03/04/12/14/17: public views, five friends, stable link, concurrent first winner and durable replay", async () => {
  const { owner, inviter, token } = await fixture();
  expect((await get(`/terms/${token}`, { Authorization: "Bearer expired-134" })).status).toBe(200);
  expect((await accept(token, inviter)).status).toBe(400);
  expect(await (await get(`/terms/${token}`, inviter)).json()).toMatchObject({ reason: "Нельзя пригласить себя" });
  expect(await (await get(`/terms/${token}`)).json()).toMatchObject({ available: true });
  expect(await catalogSql("SELECT COUNT(*) AS n FROM referrals")).toEqual([{ n: 0 }]);
  const first = await buyer(77002),
    key = crypto.randomUUID();
  const response = await accept(token, first, key);
  expect(response.status).toBe(200);
  const accepted = await response.json();
  expect(await (await accept(token, first, key)).json()).toEqual(accepted);
  expect(await (await postAuth("/api/referrals/result?shop=lavka", { key }, first)).json()).toEqual({
    result: accepted,
  });
  await catalogSql("DELETE FROM idempotency WHERE scope LIKE 'referral-accept:%'");
  expect(await (await accept(token, first)).json()).toEqual(accepted);
  const other = await buyer(77003),
    otherToken = (await (await get("", other)).json<{ token: string }>()).token;
  expect((await accept(otherToken, first)).status).toBe(400);
  const race = await buyer(77004);
  const races = await Promise.all([accept(token, race), accept(otherToken, race)]);
  expect(races.map((r) => r.status).sort()).toEqual([200, 400]);
  for (const id of [77005, 77006, 77007, 77008, 77009, 77010, 77011, 77012, 77013, 77014])
    expect((await accept(token, await buyer(id))).status).toBe(200);
  const history = await (await get("", inviter)).json<{ items: object[]; nextCursor: string }>();
  expect(history.items).toHaveLength(10);
  expect(history.nextCursor).toBeTruthy();
  const cursor = JSON.parse(history.nextCursor);
  expect(Object.keys(cursor).sort()).toEqual(["at", "id"]);
  expect(history.items).toContainEqual(expect.objectContaining({ id: cursor.id }));
  expect(typeof cursor.at).toBe("number");
  const page = await getAuth(`/api/referrals?shop=lavka&cursor=${encodeURIComponent(history.nextCursor)}`, inviter);
  expect(page.status).toBe(200);
  const text = JSON.stringify(history);
  expect(text).not.toMatch(/telegram:|recipientId|77002|friend_offer/);
  expect(
    (await getAuth(`/api/referrals?shop=lavka&cursor=${encodeURIComponent(history.nextCursor)}`, other)).status,
  ).toBe(409);
  const nominal = await catalogSql("SELECT discount_minor,reward_minor FROM referrals LIMIT 1");
  await postAuth(
    sellerPath,
    { action: "save", expectedVersion: 1, terms: { discountMinor: 40000, rewardMinor: 50000 } },
    owner.headers,
  );
  expect((await accept(token, await buyer(77021))).status).toBe(409);
  expect(await catalogSql("SELECT discount_minor,reward_minor FROM referrals LIMIT 1")).toEqual(nominal);
  await postAuth(sellerPath, { action: "pause", expectedVersion: 2 }, owner.headers);
  expect((await accept(token, await buyer(77022), undefined, 3)).status).toBe(403);
  expect(await (await accept(token, first)).json()).toEqual(accepted);
  expect(await (await get(`/terms/${token}`, first)).json()).toMatchObject({
    available: false,
    accepted: { discountMinor: 20000 },
  });
  expect((await get("", inviter)).status).toBe(200);
  expect((await getAuth("/api/referrals?shop=lavka")).status).toBe(401);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',0)")
    .bind(shop)
    .run();
  expect((await accept(token, await buyer(77023))).status).toBe(403);
});
