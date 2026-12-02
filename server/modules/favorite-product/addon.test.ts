import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { featureStatement } from "../../platform/features";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { buyer, confirm, get, post, sellerPath, shop, terms } from "./testing";

beforeAll(setupPlatform);

it("requires an explicit seller activation after addon off/on, even without an intervening Store request", async () => {
  const owner = await sellerFixture(shop);
  const a = await buyer(71239);
  expect((await postAuth(sellerPath, { action: "publish", expectedRevision: 0, terms }, owner.headers)).status).toBe(
    200,
  );
  const before = await (await post("", await confirm("sku-01", a), a)).json<{ current: object }>();
  expect(before.current).toMatchObject({ productId: "product-01" });
  async function setAddon(enabled: boolean) {
    const statement = featureStatement("lavka", "favoriteProduct", enabled);
    await env.PLATFORM.prepare(statement.sql)
      .bind(...statement.params)
      .run();
  }
  await setAddon(false);
  await setAddon(true);
  expect(await (await get("", a)).json()).toMatchObject({ program: null, activeProductId: null });
  expect(await (await get("/terms")).json()).toMatchObject({ program: null });
  expect(await (await getAuth(sellerPath, owner.headers)).json()).toMatchObject({ status: "disabled", revision: 1 });
  expect((await postAuth(sellerPath, { action: "enable", expectedRevision: 1 }, owner.headers)).status).toBe(200);
  expect(await (await get("", a)).json()).toMatchObject({
    current: before.current,
    activeProductId: "product-01",
    programRevision: 2,
  });
  await setAddon(true);
  expect(await (await get("", a)).json()).toMatchObject({ activeProductId: "product-01" });
  await setAddon(false);
  await setAddon(true);
  expect(await (await get("", a)).json()).toMatchObject({ program: null, activeProductId: null });
  expect((await postAuth(sellerPath, { action: "enable", expectedRevision: 2 }, owner.headers)).status).toBe(200);
  expect(await (await get("", a)).json()).toMatchObject({ current: before.current, activeProductId: "product-01" });
});
