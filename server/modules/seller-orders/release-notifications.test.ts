import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { notificationOrigin } from "../../platform/storefront-url";
import { placeFixtureOrder, proof } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";
import { telegramMessage } from "./notifications";

beforeAll(setupPlatform);
it("stable seller notification opens the stable platform redirect", async () => {
  const shop = "korzina-demo-lavka";
  const owner = "telegram:990000033";
  const number = await placeFixtureOrder(owner, await proof(owner, "attached"));
  await runInDurableObject(catalogStub(), (_instance, { storage }) => {
    const message = telegramMessage(
      storage,
      notificationOrigin("production"),
      shop,
      { kind: "new", order_number: number, recipient: "990000001", amount: 49000, currency: "VND" },
      Date.now(),
    );
    expect(message.reply_markup?.inline_keyboard[0][0].web_app.url).toBe(
      `https://console.korzina.app/api/platform/storefront/${shop}?destination=seller&order=${number}`,
    );
  });
});
