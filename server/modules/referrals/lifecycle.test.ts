import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { postAuth } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { catalogSql, catalogStub } from "../catalog/testing";
import { releasePromotion } from "../promo/cart";
import { referralSummary } from "./history";
import { syncReferralReward } from "./lifecycle";
import { accept, buyer, fixture, get, sellerPath, shop } from "./testing";

it("R07–15/19/20: any qualifying order, no cashback dependency, zero goods, debt, refunds, pause and replay", async () => {
  const { owner, inviter, token } = await fixture(),
    friend = await buyer(77201);
  expect((await accept(token, friend)).status).toBe(200);
  await postAuth(
    sellerPath,
    { action: "save", expectedVersion: 1, terms: { discountMinor: 40000, rewardMinor: 50000 } },
    owner.headers,
  );
  await postAuth(sellerPath, { action: "pause", expectedVersion: 2 }, owner.headers);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',0)")
    .bind(shop)
    .run();
  await runInDurableObject(catalogStub(), (_instance, ctx) =>
    ctx.storage.transactionSync(() => {
      const storage = ctx.storage,
        customer = "telegram:77201",
        now = Date.now();
      const row = { number: 13401, customer, created_at: now };
      const order = { ...snapshot, telegramLinked: true };
      for (const n of [13401, 13402])
        storage.sql.exec(
          "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,'placed','unpaid',?)",
          n,
          customer,
          now,
          JSON.stringify(order),
        );
      const finance = { paidMinor: 0, returnedMinor: 0, waivedMinor: 0, debtOpened: false };
      syncReferralReward(storage, row, order, finance, "completed", now);
      syncReferralReward(storage, row, order, { ...finance, paidMinor: 49000 }, "placed", now);
      syncReferralReward(storage, row, order, { ...finance, waivedMinor: 49000 }, "completed", now);
      const free = { ...order, itemsMinor: 0, totalMinor: 0, lines: order.lines.map((l) => ({ ...l, totalMinor: 0 })) };
      syncReferralReward(storage, row, free, finance, "completed", now);
      expect(storage.sql.exec("SELECT reward_offer FROM referrals").one()).toEqual({ reward_offer: null });
      const late = {
        ...order,
        fulfillment: {
          mode: "delivery" as const,
          available: true as const,
          inZone: true,
          feeMinor: null,
          payee: "shop" as const,
          tariff: "after_order" as const,
        },
      };
      // Deferred delivery cannot qualify until its price is confirmed.
      syncReferralReward(storage, row, late, { ...finance, paidMinor: 49000 }, "completed", now);
      expect(storage.sql.exec("SELECT reward_offer FROM referrals").one()).toEqual({ reward_offer: null });
      // A later-created order qualifies first, even while the original is in progress.
      syncReferralReward(storage, { ...row, number: 13402 }, order, { ...finance, paidMinor: 49000 }, "completed", now);
      syncReferralReward(storage, row, order, { ...finance, paidMinor: 49000 }, "completed", now);
      syncReferralReward(
        storage,
        { ...row, number: 13402 },
        order,
        { ...finance, paidMinor: 49000, returnedMinor: 49000 },
        "completed",
        now,
      );
      const invitation = storage.sql
        .exec<{ reward_offer: string; reward_order: number }>("SELECT reward_offer,reward_order FROM referrals")
        .one();
      expect(invitation.reward_order).toBe(13402);
      expect(storage.sql.exec("SELECT side FROM referral_offer_origins ORDER BY side").toArray()).toEqual([
        { side: "friend" },
        { side: "reward" },
      ]);
      expect(referralSummary(storage, true)).toEqual({
        invited: 1,
        purchases: 1,
        rewards: 1,
        issuedMinor: 50000,
        usedMinor: 0,
      });
      const friendOffer = storage.sql
        .exec<{ friend_offer: string }>("SELECT friend_offer FROM referrals")
        .one().friend_offer;
      storage.sql.exec(
        "INSERT INTO promo_uses(order_number,offer_id,customer,amount_minor) VALUES(13401,?,?,8000)",
        friendOffer,
        customer,
      );
      expect(referralSummary(storage, true)).toMatchObject({ usedMinor: 8000 });
      releasePromotion(storage, 13401);
      releasePromotion(storage, 13401);
      expect(referralSummary(storage, true)).toMatchObject({ usedMinor: 0, issuedMinor: 50000 });
    }),
  );
  const page = await (await get("", inviter)).json<{ items: { status: string }[] }>();
  expect(page.items[0].status).toBe("Награда получена");
  expect(await catalogSql("SELECT customer,source,goal FROM personal_offer_links ORDER BY customer")).toEqual([
    { customer: "telegram:77001", source: "referral", goal: "next" },
    { customer: "telegram:77201", source: "referral", goal: "next" },
  ]);
});
