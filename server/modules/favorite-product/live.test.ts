import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { featureStatement } from "../../platform/features";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { buyer, confirm, post, sellerPath, shop, terms } from "./testing";

beforeAll(setupPlatform);
it("рассылает изменения публикации и личного выбора открытой сессии, в public bootstrap только признак", async () => {
  const actor = await buyer(220222),
    owner = await sellerFixture(shop);
  const ticket = await (await postAuth("/api/orders/live-ticket?shop=lavka", {}, actor)).json<{ ticket: string }>();
  const upgrade = await getAuth(`/api/orders/live?shop=lavka&ticket=${ticket.ticket}`, {
    Upgrade: "websocket",
    Origin: "https://demo.korzina.app",
  });
  expect(upgrade.status).toBe(101);
  const socket = upgrade.webSocket;
  if (!socket) throw new Error("Нет WebSocket покупателя");
  const events: string[] = [];
  socket.addEventListener("message", ({ data }) => {
    events.push(String(data));
  });
  socket.accept();
  try {
    expect((await postAuth(sellerPath, { action: "publish", expectedRevision: 0, terms }, owner.headers)).status).toBe(
      200,
    );
    expect(await (await getAuth("/api/shop?shop=lavka")).json()).toMatchObject({ favoriteProductPublished: true });
    expect((await post("", await confirm("sku-01", actor), actor)).status).toBe(200);
    await expect.poll(() => events.map((v) => JSON.parse(v)).filter((v) => v.topic === "pricing")).toHaveLength(2);
    const set = featureStatement("lavka", "favoriteProduct", false);
    await env.PLATFORM.prepare(set.sql)
      .bind(...set.params)
      .run();
    // The flag CLI wakes the Store once after its committed D1 write.
    expect((await getAuth("/api/favorite-product/terms?shop=lavka")).status).toBe(200);
    await expect.poll(() => events.filter((v) => JSON.parse(v).topic === "pricing").length).toBe(3);
    await getAuth("/api/favorite-product/terms?shop=lavka");
    expect(events.filter((v) => JSON.parse(v).topic === "pricing")).toHaveLength(3);
  } finally {
    socket.close();
  }
});
