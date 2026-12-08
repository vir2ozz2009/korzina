import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/durable-sqlite";
import { Hono } from "hono";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { resolveFeatures } from "../../../src/shared/flags";
import { recoveredSnapshot } from "../../backup/recovery-snapshot";
import { snapshotShop } from "../../backup/snapshot";
import { handleError } from "../../middleware/errors";
import type { ShopEnv } from "../../shop/env";
import { sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { botFixtureKey, setShopBot } from "../../testing/shop-bot";
import { catalogSql, catalogStub } from "../catalog/testing";
import { assertUpload } from "../media/access";
import { snapshotMessage, telegramBroadcast } from "./message";
import { broadcastRoutes } from "./routes";

const shop = "korzina-demo-lavka";
beforeAll(setupPlatform);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("ДО-01/02: тест только в подтверждённый собственный чат, совпадающий текст/фото и безопасный повтор", async () => {
  const seller = await sellerFixture(shop);
  await env.PLATFORM.prepare("UPDATE accounts SET telegram_id='990000081' WHERE id=?").bind(seller.accountId).run();
  await env.PLATFORM.prepare("UPDATE seller_sessions SET shop_id=? WHERE account_id=?")
    .bind(shop, seller.accountId)
    .run();
  const bot = await setShopBot(env.PLATFORM, shop, "93110");
  await env.PLATFORM.prepare("INSERT INTO staff_bot_chats(shop_id,account_id,bot) VALUES(?,?,?)")
    .bind(shop, seller.accountId, bot.id)
    .run();
  const photoId = crypto.randomUUID();
  await catalogSql(
    "INSERT INTO media(id,owner,purpose,status,ready,bytes,mime,request_key,fingerprint,created_at,expires_at) VALUES(?,?,'broadcast','temp',1,1,'image/webp',?,?,?,?)",
    photoId,
    `seller:${seller.accountId}`,
    photoId,
    photoId,
    Date.now(),
    Date.now() + 86400000,
  );
  const requests: object[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>().mockImplementation(async (_, options) => {
      requests.push(JSON.parse(String(options?.body)));
      return Response.json({ ok: true, result: { message_id: 81, date: Math.floor(Date.now() / 1000) } });
    }),
  );
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const bindings = {
      storage,
      db: drizzle(storage),
      platform: env.PLATFORM,
      shop: { id: shop, slug: "lavka", status: "active", name: "Учебный", plan: "base", createdAt: 0 },
      appEnv: "demo",
      features: resolveFeatures([]),
      secrets: { ENCRYPTION_KEY: botFixtureKey },
      media: env,
    } as unknown as ShopEnv["Bindings"];
    const input = { title: "Черри 🍅", text: "Сладкие томаты", productId: null, photoId };
    const actor = { accountId: seller.accountId, role: "owner" as const, permissions: [] };
    const expected = telegramBroadcast(snapshotMessage(bindings, actor, input), "990000081");
    const router = new Hono<ShopEnv>().onError(handleError).route("/", broadcastRoutes);
    const key = crypto.randomUUID();
    const request = () =>
      new Request("https://internal/test", {
        method: "POST",
        headers: { ...seller.headers, "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(input),
      });
    expect(await (await router.fetch(request(), bindings)).json()).toEqual({ ok: true });
    expect(await (await router.fetch(request(), bindings)).json()).toEqual({ ok: true });
    expect(requests).toEqual([expected.body]);
    expect(storage.sql.exec("SELECT * FROM broadcasts").toArray()).toEqual([]);
    await env.PLATFORM.prepare("DELETE FROM staff_bot_chats WHERE account_id=?").bind(seller.accountId).run();
    expect((await router.fetch(request(), bindings)).status).toBe(400);
  });
});
it("ДО-01: загрузка broadcast разрешена publish и запрещена products без publish", () => {
  expect(() =>
    assertUpload(
      { id: "seller:publisher", seller: { accountId: "publisher", role: "employee", permissions: ["publish"] } },
      "broadcast",
      "image/webp",
    ),
  ).not.toThrow();
  expect(() =>
    assertUpload(
      { id: "seller:catalog", seller: { accountId: "catalog", role: "employee", permissions: ["products"] } },
      "broadcast",
      "image/webp",
    ),
  ).toThrow();
  expect(() => assertUpload({ id: "buyer" }, "broadcast", "image/webp")).toThrow();
});
it("ДО-07: восстановление сохраняет историю/фото и гасит send/delete вместо оживления", async () => {
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const snapshot = snapshotShop(storage);
    const delivery = snapshot.tables.find((t) => t.name === "workday_notice_delivery")!;
    const receipt = snapshot.tables.find((t) => t.name === "broadcast_receipts")!;
    const row: (string | number | null)[] = delivery.columns.map(() => null);
    row[delivery.columns.indexOf("outcome")] = "sending";
    delivery.rows.push(row);
    const remove: (string | number | null)[] = receipt.columns.map(() => null);
    remove[receipt.columns.indexOf("delete_outcome")] = "queued";
    receipt.rows.push(remove);
    const recovered = recoveredSnapshot(snapshot);
    expect(
      recovered.tables.find((t) => t.name === "workday_notice_delivery")?.rows.at(-1)?.[
        delivery.columns.indexOf("outcome")
      ],
    ).toBe("revoked");
    expect(
      recovered.tables.find((t) => t.name === "broadcast_receipts")?.rows.at(-1)?.[
        receipt.columns.indexOf("delete_outcome")
      ],
    ).toBe("unknown");
    expect(recovered.tables.find((t) => t.name === "broadcasts")).toEqual(
      snapshot.tables.find((t) => t.name === "broadcasts"),
    );
  });
});
