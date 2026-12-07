import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeAll, expect, it, vi } from "vitest";
import { placeFixtureOrder, proof } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { botFixtureKey, setShopBot } from "../../testing/shop-bot";
import { catalogSql, catalogStub } from "../catalog/testing";
import { expandStockNotices } from "./stock-notification";
import { sendWorkdayNotifications } from "./workday-notifications";

beforeAll(setupPlatform);

it("§11.5: пересечение порога повторяется только после пополнения и только у видимого товара", async () => {
  const results = [];
  for (const stock of [8, 5, 4, 8, 0]) {
    await catalogSql("UPDATE variants SET stock=? WHERE id='sku-01'", stock);
  }
  await runInDurableObject(catalogStub(), (_, { storage }) => expandStockNotices(storage));
  results.push(...(await catalogSql("SELECT remaining FROM workday_notice WHERE kind='stock' ORDER BY rowid")));
  await catalogSql("UPDATE products SET visible=0 WHERE id='product-01'");
  for (const stock of [8, 5]) {
    await catalogSql("UPDATE variants SET stock=? WHERE id='sku-01'", stock);
  }
  expect(results).toEqual([{ remaining: 5 }, { remaining: 0 }]);
  expect(await catalogSql("SELECT remaining FROM workday_notice WHERE kind='stock' ORDER BY rowid")).toEqual(results);
});

it("17а · неотправленные устаревшие этапы не догоняются", async () => {
  const number = await placeFixtureOrder("telegram:990000033", await proof("telegram:990000033", "attached"));
  await setShopBot(env.PLATFORM, "korzina-demo-lavka", "93110");
  await catalogSql(
    "UPDATE orders SET snapshot=json_set(snapshot,'$.telegramLinked',json('true')) WHERE number=?",
    number,
  );
  const spy = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", spy);
  try {
    await runInDurableObject(catalogStub(), async (_, { storage }) => {
      const now = Date.now();
      storage.sql.exec("DELETE FROM workday_notice");
      for (const kind of ["accepted", "ready", "completed"])
        storage.sql.exec(
          "INSERT INTO workday_notice(id,kind,order_number,recipient,expires_at) VALUES(?,?,?,'990000033',?)",
          kind,
          kind,
          number,
          now + 86400000,
        );
      await sendWorkdayNotifications(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, "korzina-demo-lavka", now);
      expect(spy).not.toHaveBeenCalled();
      expect(storage.sql.exec("SELECT outcome FROM workday_notice_delivery").toArray()).toEqual([
        { outcome: "failed" },
        { outcome: "failed" },
        { outcome: "failed" },
      ]);
      await sendWorkdayNotifications(
        storage,
        { ...env, ENCRYPTION_KEY: botFixtureKey },
        "korzina-demo-lavka",
        now + 86400001,
      );
      expect(spy).not.toHaveBeenCalled();
    });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("17а · без бота события ожидают канал не дольше суток", async () => {
  await env.PLATFORM.prepare("DELETE FROM shop_bots WHERE shop_id=?").bind("korzina-demo-lavka").run();
  const spy = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", spy);
  try {
    await runInDurableObject(catalogStub(), async (_instance, { storage }) => {
      const now = Date.now();
      storage.sql.exec("DELETE FROM workday_notice");
      storage.sql.exec(
        "INSERT INTO workday_notice(id,kind,recipient,expires_at) VALUES('seller','stock',NULL,?),('buyer','chat','990000033',?)",
        now + 86_400_000,
        now + 86_400_000,
      );
      await sendWorkdayNotifications(storage, env, "korzina-demo-lavka", now);
      await sendWorkdayNotifications(storage, env, "korzina-demo-lavka", now + 60_000);
      expect(spy).not.toHaveBeenCalled();
      expect(storage.sql.exec("SELECT id,expanded FROM workday_notice ORDER BY id").toArray()).toEqual([
        { id: "buyer", expanded: 0 },
        { id: "seller", expanded: 0 },
      ]);
      expect(storage.sql.exec("SELECT * FROM workday_notice_delivery").toArray()).toEqual([]);
      await sendWorkdayNotifications(storage, env, "korzina-demo-lavka", now + 86400001);
      expect(storage.sql.exec("SELECT expanded FROM workday_notice").toArray()).toEqual([
        { expanded: 1 },
        { expanded: 1 },
      ]);
    });
  } finally {
    vi.unstubAllGlobals();
  }
});
