import { env } from "cloudflare:workers";
import { expect } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { setShopBot } from "../../testing/shop-bot";
import { buyer } from "../favorite-product/testing";

export { buyer };
export const shop = "korzina-demo-lavka",
  sellerPath = "/api/seller/referrals?store=lavka";
export const get = (path = "", headers?: HeadersInit) => getAuth(`/api/referrals${path}?shop=lavka`, headers);
export const accept = (token: string, headers: HeadersInit, key = crypto.randomUUID(), expectedVersion = 1) =>
  postAuth("/api/referrals/accept?shop=lavka", { token, expectedVersion }, { ...headers, "Idempotency-Key": key });
export async function fixture() {
  await setupPlatform();
  await setShopBot(env.PLATFORM, shop, "91234");
  const owner = await sellerFixture(shop),
    inviter = await buyer(77001);
  const response = await postAuth(
    sellerPath,
    { action: "save", expectedVersion: 0, terms: { discountMinor: 20000, rewardMinor: 30000 } },
    owner.headers,
  );
  expect(response.status).toBe(200);
  const data = await (await get("", inviter)).json<{ token: string }>();
  return { owner, inviter, token: data.token };
}
