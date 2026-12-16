import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { RequestMetrics } from "../../metrics";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";
import { orderChatList } from "./list";

beforeAll(setupPlatform);
it.each([1, 40])("Р5-Д1: %i переписок — фото из текущего JOIN без чтения товаров/строк/истории", async (count) => {
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const subject = `telegram:986${count}`;
    for (let i = 0; i < count; i++) {
      const { number } = storage.sql
        .exec<{ number: number }>(
          "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES(?,?,'placed','unpaid',?) RETURNING number",
          subject,
          i,
          JSON.stringify(snapshot),
        )
        .one();
      storage.sql.exec(
        "INSERT INTO buyer_order_events(order_number,actor,event,created_at,details) VALUES(?,?,'chat.seller',?,?)",
        number,
        "seller",
        i,
        JSON.stringify({ text: "Привет" }),
      );
    }
    // Original buyer list at c42082c. The read projection copies only snapshot.image; no catalog/line reads.
    const baseline = new RequestMetrics();
    baseline
      .storage(storage)
      .sql.exec(
        `SELECT c.order_number AS number,o.status AS stage,c.last_at AS lastAt,c.last_preview AS preview,
       c.buyer_unread AS unread,c.waiting FROM order_chat c JOIN orders o ON o.number=c.order_number
       WHERE o.customer=? ORDER BY (c.buyer_unread>0) DESC,c.last_at DESC,c.order_number DESC LIMIT 21`,
        subject,
      )
      .toArray();
    const measured = new RequestMetrics();
    const result = orderChatList(measured.storage(storage), { side: "buyer", id: subject });
    expect(result.chats).toHaveLength(Math.min(count, 20));
    expect(result.chats[0].image).toEqual(snapshot.lines[0].image);
    expect(measured.snapshot()).toMatchObject({ sql: 1, rowsWritten: 0 });
    expect(measured.snapshot().rowsRead).toBeLessThanOrEqual(baseline.snapshot().rowsRead);
    const current = new RequestMetrics();
    const photoStorage = current.storage(storage);
    const latest = orderChatList(photoStorage, { side: "buyer", id: subject }, undefined, "all", Date.now(), {
      storage: photoStorage,
      shop: { id: "korzina-demo-lavka" },
      media: { MEDIA_PUBLIC_URL: env.MEDIA_PUBLIC_URL },
    });
    expect(latest.chats).toHaveLength(Math.min(count, 20));
    expect(latest.chats[0].image).not.toBeNull();
    expect(current.snapshot()).toMatchObject({ sql: 1, rowsWritten: 0 });
  });
});
