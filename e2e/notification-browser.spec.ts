import { placePickup } from "./seller-orders";
import { expect, test } from "./test";

test("17а: две вкладки получают один сигнал; смена ведущей не повторяет уведомление", async ({ browser, baseURL }) => {
  const seller = await browser.newContext({ baseURL }),
    buyer = await browser.newContext({ baseURL });
  const alerts: string[] = [];
  let connections = 0;
  try {
    await seller.exposeBinding("recordNotice", (_, title: string) => alerts.push(title));
    await seller.addInitScript(() => {
      Object.defineProperty(document, "visibilityState", { get: () => "hidden" });
      class TestNotification {
        static permission = "granted";
        onclick = null;
        constructor(title: string) {
          void (window as unknown as { recordNotice(title: string): Promise<void> }).recordNotice(title);
        }
        close() {}
      }
      Object.defineProperty(window, "Notification", { value: TestNotification });
    });
    expect((await seller.request.post("/__e2e/test2/seller")).status()).toBe(204);
    const first = await seller.newPage(),
      second = await seller.newPage();
    const sockets: (typeof first)[] = [];
    for (const page of [first, second])
      page.on("websocket", (socket) => {
        if (socket.url().includes("/seller/orders/live")) {
          connections++;
          sockets.push(page);
        }
      });
    await first.goto("/seller/orders?store=test2&shop=test2");
    await expect(first).toHaveTitle(/Заказы ·/);
    await second.goto("/seller/orders?store=test2&shop=test2");
    await expect(second.getByRole("heading", { name: "Заказы", exact: true })).toBeVisible();
    await expect.poll(() => connections).toBe(1);
    const order = await placePickup(buyer.request, false);
    await expect.poll(() => alerts.filter((s) => s.endsWith(`№${order.number}`))).toHaveLength(1);
    await expect.poll(() => second.title()).toBe(await first.title());
    const leader = sockets[0],
      follower = leader === first ? second : first;
    await leader.close();
    await expect.poll(() => connections).toBe(2);
    await expect(follower).toHaveTitle(/\([1-9]\d*\) Заказы ·/);
    expect(alerts.filter((s) => s.endsWith(`№${order.number}`))).toHaveLength(1);
  } finally {
    await seller.close();
    await buyer.close();
  }
});
