import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { Hono } from "hono";
import { beforeAll, expect, it } from "vitest";
import { startExchange } from "../modules/auth/telegram-exchange";
import { ShopContextCache } from "../platform/shop-context";
import type { ShopEnv } from "../shop/env";
import type { Shop } from "../shop/Shop";
import { setupPlatform } from "../testing/platform";
import { snapshotDigest } from "./recovery-snapshot";

beforeAll(setupPlatform);
const id = "korzina-demo-lavka";
const shop = () => exports.Shop.get(exports.Shop.idFromName(id));
const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
const metadata = () => new ShopContextCache().read(new Request("https://demo.korzina.app/api/shop?shop=lavka"), env);

it("PF-B: stop new requests, drain the admitted request and its background writes before snapshot verification", async () => {
  const info = await metadata();
  await runInDurableObject(shop(), async (instance, ctx) => {
    const current = instance as unknown as { router: Hono<ShopEnv> };
    const original = current.router;
    const request = deferred(),
      background = deferred();
    let completed = false;
    current.router = new Hono<ShopEnv>().get("/api/pending", async (c) => {
      c.env.object.waitUntil(
        background.promise.then(() => {
          ctx.storage.sql.exec("INSERT INTO settings(key,value) VALUES('pending-recovery','completed')");
        }),
      );
      await request.promise;
      return c.json({ ok: true });
    });
    try {
      const expected = await snapshotDigest(instance.backupSnapshot());
      const pending = instance.fetch(
        new Request("https://internal/api/pending", {
          headers: { "x-korzina-shop": encodeURIComponent(JSON.stringify(info)) },
        }),
      );
      const begin = instance.beginShopRecovery(id, "pending-request", expected).finally(() => {
        completed = true;
      });
      // Attach rejection immediately: the background mutation must invalidate confirmation.
      const outcome = begin.then(
        () => "locked",
        () => "conflict",
      );
      await Promise.resolve();
      expect(completed).toBe(false);
      expect(await ctx.storage.get("shop-recovery")).toBeUndefined();
      expect((await instance.fetch(new Request("https://internal/api/shop"))).status).toBe(503);
      request.resolve();
      expect((await pending).status).toBe(200);
      expect(completed).toBe(false);
      background.resolve();
      expect(await outcome).toBe("conflict");
      expect(await ctx.storage.get("shop-recovery")).toBeUndefined();
      expect((await instance.fetch(new Request("https://internal/api/shop"))).status).not.toBe(503);
    } finally {
      request.resolve();
      background.resolve();
      current.router = original;
    }
  });
});

it("PF-B: drain an alarm before locking, close old subscriptions and safely resume the same operation", async () => {
  await runInDurableObject(shop(), async (instance, ctx) => {
    const current = instance as Shop & { dispatchOrderNotifications(): Promise<void> };
    const original = current.dispatchOrderNotifications;
    const entered = deferred(),
      release = deferred();
    let deliveries = 0;
    current.dispatchOrderNotifications = async () => {
      entered.resolve();
      await release.promise;
      deliveries++;
    };
    const sockets = new WebSocketPair();
    ctx.acceptWebSocket(sockets[1], ["seller:old-role"]);
    sockets[0].accept();
    try {
      const pending = instance.alarm();
      await entered.promise;
      const expected = await snapshotDigest(instance.backupSnapshot());
      const begin = instance.beginShopRecovery(id, "alarm-drain", expected);
      const retry = instance.beginShopRecovery(id, "alarm-drain", expected);
      await Promise.resolve();
      expect(await ctx.storage.get("shop-recovery")).toBeUndefined();
      release.resolve();
      await pending;
      await Promise.all([begin, retry]);
      expect(deliveries).toBe(1);
      expect(sockets[1].readyState).not.toBe(WebSocket.OPEN);
      expect(await instance.beginShopRecovery(id, "alarm-drain", expected)).toEqual({ resumed: true });
      await instance.alarm();
      expect(deliveries).toBe(1);
      await instance.cancelShopRecovery(id, "alarm-drain");
    } finally {
      release.resolve();
      current.dispatchOrderNotifications = original;
      sockets[0].close();
    }
  });
});

it("PF-B: locked mutating RPCs cannot bypass maintenance, while snapshots and recovery stay available after restart", async () => {
  const expected = await snapshotDigest(await shop().backupSnapshot());
  await shop().beginShopRecovery(id, "rpc-lock", expected);
  await evictDurableObject(shop());
  const before = await shop().backupSnapshot();
  expect((await shop().fetch(new Request("https://internal/api/shop"))).status).toBe(503);
  await runInDurableObject(shop(), async (instance) => {
    await expect(instance.launchReadiness(id)).rejects.toThrow("Магазин восстанавливается");
    expect(
      await instance.launchDraft(id, {
        actor: "missing",
        via: "admin",
        command: { key: "blocked", fingerprint: "blocked" },
      }),
    ).toMatchObject({ ok: false, code: "AUTH_UNAVAILABLE" });
    await expect(instance.confirmBuyerTelegram(id, `purchase_${"a".repeat(32)}`, "12345", "Test")).rejects.toThrow(
      "Магазин восстанавливается",
    );
    expect(() => instance.extendBuyerVisit(id, "missing")).toThrow("Магазин восстанавливается");
    await expect(instance.seedDemoCatalog(id)).rejects.toThrow("Магазин восстанавливается");
    expect(instance.shopRecoveryStatus(id, "rpc-lock")).toEqual({ active: true });
    expect(instance.shopRecoveryStatus(id, "another-operation")).toEqual({ active: false });
  });
  expect(await shop().backupSnapshot()).toEqual(before);
  expect(
    (
      await exports.Shop.get(exports.Shop.idFromName("korzina-demo-test2")).fetch(
        new Request("https://internal/api/shop"),
      )
    ).status,
  ).not.toBe(503);
  await shop().cancelShopRecovery(id, "rpc-lock");
  expect((await shop().fetch(new Request("https://internal/api/shop"))).status).not.toBe(503);
});

it("PF-B: a previously admitted asynchronous buyer RPC finishes before confirmation is checked", async () => {
  await runInDurableObject(shop(), async (instance, ctx) => {
    const { exchange } = await startExchange(ctx.storage, "browser:pending-buyer", "KorzinaTestBot");
    const expected = await snapshotDigest(instance.backupSnapshot());
    const buyer = instance.confirmBuyerTelegram(id, exchange, "12345", "Pending buyer");
    const begin = instance.beginShopRecovery(id, "buyer-drain", expected);
    const outcome = begin.then(
      () => "locked",
      () => "conflict",
    );
    await buyer;
    expect(await outcome).toBe("conflict");
    expect(instance.shopRecoveryStatus(id, "buyer-drain")).toEqual({ active: false });
    expect(await ctx.storage.get("shop-recovery")).toBeUndefined();
    expect(
      ctx.storage.sql
        .exec("SELECT telegram_subject FROM customer_telegram_exchanges WHERE telegram_subject='telegram:12345'")
        .toArray(),
    ).toHaveLength(1);
  });
});
