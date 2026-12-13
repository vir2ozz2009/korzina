import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";
import { buyerOrderRow } from "../checkout/buyer-orders";
import { buyerPersonalOffers } from "../personal-offers/buyer";
import { profileSummary } from "../profile/summary";
import { type ChatActor, chatOrder } from "./access";
import { orderChatList } from "./list";
import { orderChatHistory } from "./read";

beforeAll(setupPlatform);
it("Р5-06/07/08/09/Д3: глобальные ожидания, страницы, закрытость прежде долга, настоящее время завершения и независимое unread", async () => {
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const now = Date.now();
    const actor: ChatActor = { side: "buyer", id: "telegram:r5-list" };
    const numbers: number[] = [];
    for (let i = 0; i < 25; i++) {
      const { number } = storage.sql
        .exec<{ number: number }>(
          "INSERT INTO orders(customer,created_at,status,payment_status,snapshot,fulfillment_state) VALUES(?,?,'accepted','unpaid',?,?) RETURNING number",
          actor.id,
          now - 20 * 86_400_000,
          JSON.stringify({ ...snapshot, telegramLinked: true }),
          JSON.stringify(i === 0 ? { debtMinor: 300 } : {}),
        )
        .one();
      numbers.push(number);
      storage.sql.exec(
        "INSERT INTO buyer_order_events(order_number,actor,event,created_at,details) VALUES(?,'seller','chat.seller',?,?)",
        number,
        now + i,
        JSON.stringify({ text: `Строка ${i}` }),
      );
    }
    const first = orderChatList(storage, actor, undefined, "all", now);
    expect(first.chats[0]).toMatchObject({
      number: numbers[0],
      waiting: true,
      unread: 1,
      writable: true,
      previewSide: "seller",
    });
    const second = orderChatList(storage, actor, first.cursor, "all", now);
    expect(new Set([...first.chats, ...second.chats].map((c) => c.number)).size).toBe(25);
    expect(profileSummary(storage, actor.id, true, false)).toMatchObject({ waiting: true, unread: 25 });
    storage.sql.exec("UPDATE order_chat SET buyer_unread=0 WHERE customer=?", actor.id);
    expect(profileSummary(storage, actor.id, true, false)).toMatchObject({ waiting: true, unread: 0 });
    const closed = numbers[0];
    storage.sql.exec("UPDATE orders SET status='completed' WHERE number=?", closed);
    storage.sql.exec(
      "INSERT INTO buyer_order_events(order_number,actor,event,created_at) VALUES(?,'seller','order.complete',?)",
      closed,
      now - 7 * 86_400_000,
    );
    const boundary = chatOrder(storage, closed, actor, now);
    expect(boundary.writable).toBe(0);
    expect(chatOrder(storage, closed, actor, now - 1).writable).toBe(1);
    storage.sql.exec(
      "INSERT INTO buyer_order_events(order_number,actor,event,created_at,details) VALUES(?,'seller','chat.seller',?,?)",
      closed,
      now - 1,
      JSON.stringify({ text: "История после завершения" }),
    );
    expect(chatOrder(storage, closed, actor, now).writable).toBe(0);
    expect(buyerOrderRow(storage, actor.id, closed).completed_at).toBe(now - 7 * 86_400_000);
    const grouped = orderChatList(storage, actor, undefined, "all", now);
    expect(grouped.closedCount).toBe(1);
    expect(grouped.chats.every((c) => c.writable)).toBe(true);
    expect(orderChatList(storage, actor, grouped.cursor, "all", now).chats.at(-1)).toMatchObject({
      number: closed,
      writable: false,
      waiting: true,
    });
    expect(profileSummary(storage, actor.id, true, false).waiting).toBe(true);
    const history = orderChatHistory(storage, actor, closed, {});
    expect(history.writable).toBe(false);
    expect(history.balance).toMatchObject({ amountMinor: 300 });
  });
});
it("Р5-08/12/Д1: серверный фильтр продавца, текущий снимок фото, смена владельца и времени/замены", async () => {
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const now = Date.now();
    const owner = "telegram:r5-ownership";
    const create = (work: object, event = "chat.seller") => {
      const { number } = storage.sql
        .exec<{ number: number }>(
          "INSERT INTO orders(customer,created_at,status,payment_status,snapshot,fulfillment_state) VALUES(?,?,'accepted','unpaid',?,?) RETURNING number",
          owner,
          now,
          JSON.stringify(snapshot),
          JSON.stringify(work),
        )
        .one();
      storage.sql.exec(
        "INSERT INTO buyer_order_events(order_number,actor,event,created_at,details) VALUES(?,'actor',?,?,?)",
        number,
        event,
        now,
        JSON.stringify({ text: "Сообщение" }),
      );
      return number;
    };
    const bySeller = create({ timeChange: { id: "t", status: "pending", by: "seller" } });
    const byBuyer = create({ timeChange: { id: "t", status: "pending", by: "buyer" } });
    const replacement = create({ composition: { id: "c", expiresAt: now + 10000 } }, "chat.buyer");
    const list = orderChatList(storage, { side: "buyer", id: owner }, undefined, "all", now);
    expect(list.chats.filter((c) => c.waiting).map((c) => c.number)).toEqual([replacement, bySeller]);
    expect(list.chats.find((c) => c.number === byBuyer)?.waiting).toBe(false);
    const filtered = orderChatList(storage, { side: "seller", id: "seller" }, undefined, "waiting", now);
    expect(filtered.chats.some((c) => c.number === replacement)).toBe(true);
    expect(filtered.chats.some((c) => c.number === bySeller)).toBe(false);
    const image = { src: "/media/r5.webp", srcSet: "/media/r5-small.webp 160w", width: 160, height: 160 };
    storage.sql.exec(
      "UPDATE orders SET snapshot=?,customer='telegram:r5-new' WHERE number=?",
      JSON.stringify({ ...snapshot, lines: [{ ...snapshot.lines[0], image }] }),
      replacement,
    );
    expect(orderChatList(storage, { side: "buyer", id: owner }).chats.some((c) => c.number === replacement)).toBe(
      false,
    );
    expect(orderChatList(storage, { side: "buyer", id: "telegram:r5-new" }).chats[0].image).toEqual(image);
    expect(() => chatOrder(storage, replacement, { side: "buyer", id: owner })).toThrow();
  });
});
it("Р5-03: счётчик личных предложений охватывает21 запись, не включает общие/выключенные", async () => {
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const subject = "telegram:r5-offers";
    for (let i = 0; i < 21; i++) {
      const id = `r5-offer-${i}`;
      storage.sql.exec(
        "INSERT INTO promo_offers(id,revision,state,kind,terms,actor,updated_at) VALUES(?,1,'published','automatic',?,'test',0)",
        id,
        JSON.stringify({
          name: "Для вас",
          kind: "automatic",
          discount: { type: "percent", value: 500 },
          scope: { type: "all" },
        }),
      );
      storage.sql.exec(
        "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at) VALUES(?,?,'permanent',?)",
        id,
        subject,
        i,
      );
    }
    expect(profileSummary(storage, subject, true, true).offers).toBe(21);
    expect(profileSummary(storage, subject, false, true).offers).toBe(0);
    expect(profileSummary(storage, subject, true, false).offers).toBe(0);
    const first = buyerPersonalOffers(storage, subject, "self");
    const second = buyerPersonalOffers(storage, subject, "self", first.nextCursor ?? undefined);
    const third = buyerPersonalOffers(storage, subject, "self", second.nextCursor ?? undefined);
    expect([...first.items, ...second.items, ...third.items]).toHaveLength(21);
  });
});
