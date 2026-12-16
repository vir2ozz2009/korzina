import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { applicationBuyer, applicationProduct, shop } from "../made-to-order/testing";

beforeAll(setupPlatform);
it("D-MTO-L3-01: products-only получает сигнал спроса без доступа к заказам, отзыв прав запрещает новый канал", async () => {
  const seller = await sellerFixture(shop, "employee", ["products"]);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='custom' WHERE account_id=?")
    .bind(seller.accountId)
    .run();
  expect((await getAuth("/api/seller/orders?store=lavka", seller.headers)).status).toBe(403);
  const ticket = await postAuth("/api/seller/orders/live-ticket?store=lavka", {}, seller.headers);
  expect(ticket.status).toBe(200);
  const { ticket: token } = await ticket.json<{ ticket: string }>();
  const upgrade = await getAuth(`/api/seller/orders/live?store=lavka&ticket=${token}`, {
    Upgrade: "websocket",
    Origin: "https://demo.korzina.app",
  });
  expect(upgrade.status).toBe(101);
  const socket = upgrade.webSocket;
  if (!socket) throw new Error("Нет учебного канала");
  const events: { topic: string; notification?: unknown; id?: unknown }[] = [];
  socket.addEventListener("message", ({ data }) => {
    events.push(JSON.parse(String(data)));
  });
  socket.accept();
  try {
    const product = await applicationProduct(false),
      buyer = await applicationBuyer("guest");
    expect(
      (
        await postAuth(
          "/api/restock?shop=lavka",
          { variantId: product.variant, wave: 0, expectedRevision: 0, selected: true },
          buyer.headers,
        )
      ).status,
    ).toBe(200);
    await expect.poll(() => events.some((event) => event.topic === "offers")).toBe(true);
    expect(events.every((event) => event.id === undefined && event.notification === undefined)).toBe(true);
    expect((await getAuth("/api/seller/orders?store=lavka", seller.headers)).status).toBe(403);
    await env.PLATFORM.prepare("UPDATE memberships SET permissions='[]' WHERE account_id=?")
      .bind(seller.accountId)
      .run();
    expect((await postAuth("/api/seller/orders/live-ticket?store=lavka", {}, seller.headers)).status).toBe(403);
  } finally {
    socket.close();
  }
});
