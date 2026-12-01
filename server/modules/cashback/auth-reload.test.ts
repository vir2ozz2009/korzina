import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/durable-sqlite";
import { beforeAll, expect, it } from "vitest";
import { cookieFrom, signedInitData } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { botFixtureKey, setShopBot } from "../../testing/shop-bot";
import { customerAuth } from "../auth/routes";
import { confirmBrowserBuyer } from "../auth/telegram-exchange";
import { catalogStub } from "../catalog/testing";

beforeAll(setupPlatform);
it("П-08: повторный подписанный Telegram-вход и finish той же личности сохраняют выбор, смена/новый вход/logout очищают", async () => {
  const shopId = "korzina-demo-lavka";
  const bot = await setShopBot(env.PLATFORM, shopId, "12345");
  const initData = await signedInitData(bot.token, { user: JSON.stringify({ id: 33345, first_name: "Покупатель" }) });
  const otherData = await signedInitData(bot.token, { user: JSON.stringify({ id: 33346, first_name: "Другой" }) });
  await runInDurableObject(catalogStub(), async (_instance, { storage }) => {
    const bindings = {
      shop: { id: shopId, slug: "test", name: "Test", status: "active", plan: "base", createdAt: 0 },
      features: { cashback: true, promotions: true, maps: true },
      db: drizzle(storage),
      storage,
      secrets: { ENCRYPTION_KEY: botFixtureKey },
      platform: env.PLATFORM,
      media: env,
    };
    const submit = (route: string, body: object, Cookie?: string) =>
      customerAuth.fetch(
        new Request(`https://demo.korzina.app${route}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": crypto.randomUUID(),
            ...(Cookie ? { Cookie } : {}),
          },
          body: JSON.stringify(body),
        }),
        bindings,
      );
    const select = (subject = "telegram:33345") =>
      storage.sql.exec(
        'INSERT INTO carts(customer,cashback_selection,revision) VALUES(?,\'{"selection":{"mode":"spend","amountMinor":2000},"accepted":"fixture"}\',4) ON CONFLICT(customer) DO UPDATE SET cashback_selection=excluded.cashback_selection,revision=4',
        subject,
      );
    const current = (subject = "telegram:33345") =>
      storage.sql
        .exec<{ selection: string | null; revision: number }>(
          "SELECT cashback_selection AS selection,revision FROM carts WHERE customer=?",
          subject,
        )
        .one();
    const first = await submit("/telegram", { initData });
    expect(first.status).toBe(201);
    select();
    const selected = current();
    const repeated = await submit("/telegram", { initData }, cookieFrom(first));
    expect(repeated.status).toBe(201);
    expect(current()).toEqual(selected);
    const start = await submit("/telegram/start", {}, cookieFrom(repeated));
    const { exchange } = await start.json<{ exchange: string }>();
    await confirmBrowserBuyer(storage, exchange, "33345", "Покупатель");
    const finished = await submit("/telegram/finish", { exchange }, cookieFrom(repeated));
    expect(finished.status).toBe(200);
    expect(current()).toEqual(selected);
    select("telegram:33346");
    const switched = await submit("/telegram", { initData: otherData }, cookieFrom(finished));
    expect(switched.status).toBe(201);
    expect(current("telegram:33346")).toEqual({ selection: null, revision: 5 });
    const newLogin = await submit("/telegram", { initData });
    expect(newLogin.status).toBe(201);
    expect(current()).toEqual({ selection: null, revision: 5 });
    select();
    expect((await submit("/logout", {}, cookieFrom(newLogin))).status).toBe(200);
    expect(current()).toEqual({ selection: null, revision: 5 });
  });
});
