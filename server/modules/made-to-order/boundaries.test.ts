import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { getAuth, postAuth } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, catalogStub } from "../catalog/testing";
import { stockNotesSql } from "../restock/workday";
import { applications } from "./read";
import { applicationBuyer, applicationFixture, applicationProduct, shop } from "./testing";

beforeAll(setupPlatform);
it("А-03/10: чужое и истёкшее фото не присоединяются, неверная цена не создаёт предложение", async () => {
  const f = await applicationFixture(),
    other = await applicationBuyer();
  for (const [owner, expires] of [
    [other.subject, Date.now() + 60000],
    [f.buyer.subject, 0],
  ] as const) {
    const id = crypto.randomUUID();
    await catalogSql(
      "INSERT INTO media(id,owner,purpose,status,ready,bytes,mime,request_key,fingerprint,created_at,expires_at) VALUES(?,?,'chat','temp',1,5,'image/webp',?,?,?,?)",
      id,
      owner,
      id,
      id,
      Date.now(),
      expires,
    );
    expect(
      (await postAuth(`/api/applications/${f.id}?shop=lavka`, { text: "Фото", mediaId: id }, f.buyer.headers)).status,
    ).toBe(403);
    expect((await getAuth(`/api/applications/${f.id}/photos/${id}?shop=lavka`, other.headers)).status).toBe(403);
  }
  for (const amount of [0, -1, 1.5, 1_000_000_000_001]) expect((await f.offer(amount)).status).toBe(400);
  expect((await f.history()).entries).toHaveLength(1);
});
it("А-01/16/18: выключение закрывает покупку, история читается; удаление источника не удаляет чат", async () => {
  const f = await applicationFixture();
  await f.offer();
  await env.PLATFORM.prepare("INSERT INTO feature_overrides(shop_id,key,enabled) VALUES(?,'madeToOrder',0)")
    .bind(shop)
    .run();
  expect((await f.history()).available).toBe(false);
  expect((await f.offer()).status).toBe(409);
  await env.PLATFORM.prepare("DELETE FROM feature_overrides WHERE shop_id=? AND key='madeToOrder'").bind(shop).run();
  await catalogSql("DELETE FROM variants WHERE product_id=?", f.product.id);
  await catalogSql("DELETE FROM products WHERE id=?", f.product.id);
  expect(await f.history()).toMatchObject({ name: "Блинный торт", available: false });
  expect((await f.history()).entries).toHaveLength(2);
});
it("А-12/16/19: заметка использует свой счётчик 0/1/7, режим и удаление завершают спрос без доставки", async () => {
  const p = await applicationProduct(false);
  await catalogSql(
    "INSERT INTO workday_notice(id,kind,product,variant,remaining,expires_at,product_id,variant_id) VALUES(?,'stock','Блинный торт','1 кг',0,?,?,?)",
    p.id,
    Date.now() + 60000,
    p.id,
    p.variant,
  );
  const notes = async () =>
    JSON.parse(String((await catalogSql(`SELECT ${stockNotesSql} AS notes`))[0]?.notes)).filter(
      (n: { id: string }) => n.id === p.id,
    );
  expect((await notes())[0].waitingCount).toBe(0);
  for (let i = 0; i < 7; i++) {
    const b = await applicationBuyer("guest");
    expect(
      (
        await postAuth(
          "/api/restock?shop=lavka",
          { variantId: p.variant, wave: 0, expectedRevision: 0, selected: true },
          b.headers,
        )
      ).status,
    ).toBe(200);
    if (i === 0) expect((await notes())[0].waitingCount).toBe(1);
  }
  expect((await notes())[0].waitingCount).toBe(7);
  await catalogSql("UPDATE products SET made_to_order=1 WHERE id=?", p.id);
  expect(await catalogSql("SELECT 1 FROM restock_asks WHERE variant_id=?", p.variant)).toHaveLength(0);
  expect(
    await catalogSql("SELECT 1 FROM product_messages_outbox WHERE kind='restock' AND source=?", p.variant),
  ).toHaveLength(0);
  expect(await notes()).toHaveLength(0);
});
it("А-17: 56 заявок, общий unread за первой страницей, два ограниченных запроса без N+1", async () => {
  const b = await applicationBuyer();
  await runInDurableObject(catalogStub(), (_instance, { storage }) => {
    storage.transactionSync(() => {
      for (let i = 0; i < 56; i++)
        storage.sql.exec(
          "INSERT INTO applications(id,customer,product_id,name,initial_text,currency,last_at,buyer_unread) VALUES(?,?,?,'Торт','Текст','VND',?,?)",
          `page-${i}`,
          b.subject,
          `p-${i}`,
          i,
          i === 0 ? 3 : 0,
        );
    });
    const first = applications(storage, { side: "buyer", id: b.subject });
    expect(first.items).toHaveLength(50);
    expect(first.count).toBe(56);
    expect(first.unread).toBe(3);
    const last = applications(storage, { side: "buyer", id: b.subject }, first.cursor);
    expect(last.items).toHaveLength(6);
    expect(last.items.at(-1)?.id).toBe("page-0");
    expect(last.unread).toBe(3);
    const plan = storage.sql
      .exec(
        "EXPLAIN QUERY PLAN SELECT id FROM applications WHERE customer=? ORDER BY last_at DESC,id DESC LIMIT 51",
        b.subject,
      )
      .toArray();
    expect(JSON.stringify(plan)).toContain("applications_customer_page");
    expect(JSON.stringify(plan)).not.toContain("TEMP B-TREE");
  });
});

it("А-03/17: действующее описание цены доступно после первой страницы сообщений", async () => {
  const f = await applicationFixture();
  await f.offer(320000, "Действующее описание");
  for (let i = 0; i < 51; i++)
    await catalogSql(
      "INSERT INTO application_events(application_id,actor,side,kind,details,created_at) VALUES(?,?,'buyer','message','{\"text\":\"Уточнение\"}',?)",
      f.id,
      f.buyer.subject,
      Date.now(),
    );
  const history = await f.history();
  expect(history.entries.some((entry) => entry.kind === "offer")).toBe(false);
  expect(history.currentOffer?.description).toBe("Действующее описание");
});
