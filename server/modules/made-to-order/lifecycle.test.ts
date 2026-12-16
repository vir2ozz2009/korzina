import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { OrderChatList } from "../../../src/shared/contracts/order-chat";
import { getAuth, postAuth } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { mergeBuyer } from "../buyer/merge";
import { catalogSql, catalogStub } from "../catalog/testing";
import { setupCheckout } from "../checkout/testing";
import { applicationBuyer, applicationFixture, applicationProduct, shop } from "./testing";

beforeAll(setupPlatform);

it("А-04/05/10: новая цена отзывает старую строку, ключ не меняет результат, отзыв chat немедленный", async () => {
  const f = await applicationFixture();
  const initial = await f.offer(),
    first = await initial.json<{ id: string }>();
  expect(initial.status).toBe(200);
  const add = await postAuth(
    "/api/cart?shop=lavka",
    { variantId: `offer:${first.id}`, quantity: 1, expectedRevision: 0 },
    f.buyer.headers,
  );
  expect(add.status).toBe(200);
  const ordinary = await applicationProduct(false);
  await catalogSql("UPDATE variants SET stock=4 WHERE id=?", ordinary.variant);
  const current = await (await getAuth("/api/cart?shop=lavka", f.buyer.headers)).json<Cart>();
  const mixed = await postAuth(
    "/api/cart?shop=lavka",
    { variantId: ordinary.variant, quantity: 1, expectedRevision: current.revision },
    f.buyer.headers,
  );
  expect(mixed.status).toBe(200);
  expect((await mixed.json<Cart>()).lines).toHaveLength(2);
  expect((await f.offer(350000)).status).toBe(200);
  const cart = await (await getAuth("/api/cart?shop=lavka", f.buyer.headers)).json<Cart>();
  expect(cart.lines.find((line) => line.offer)).toMatchObject({
    available: false,
    priceMinor: 320000,
    offer: { state: "changed", currentAmountMinor: 350000 },
  });
  const headers = { ...f.buyer.headers, "Idempotency-Key": crypto.randomUUID() };
  const closeBody = { expectedRevision: (await f.history()).revision };
  expect((await postAuth(`/api/applications/${f.id}/close?shop=lavka`, closeBody, headers)).status).toBe(200);
  expect((await postAuth(`/api/applications/${f.id}/close?shop=lavka`, { expectedRevision: 99 }, headers)).status).toBe(
    409,
  );
  expect((await f.history()).open).toBe(false);
  expect((await postAuth(`/api/applications/${f.id}?shop=lavka`, { text: "Позже" }, f.buyer.headers)).status).toBe(409);
  await env.PLATFORM.prepare("UPDATE memberships SET permissions='[]' WHERE shop_id=? AND account_id=?")
    .bind(shop, f.seller.accountId)
    .run();
  expect((await getAuth(`/api/seller/applications/${f.id}?store=lavka`, f.seller.headers)).status).toBe(403);
  expect((await getAuth(`/api/applications/${f.id}?shop=test2`, f.buyer.headers)).status).not.toBe(200);
});
it("А-06/08/09: только один checkout, отмена при новой открытой заявке сохраняет историю", async () => {
  await setupCheckout();
  const f = await applicationFixture();
  const quote = await (await f.offer()).json<{ id: string }>();
  const added = await postAuth(
    "/api/cart?shop=lavka",
    { variantId: `offer:${quote.id}`, quantity: 1, expectedRevision: 0 },
    f.buyer.headers,
  );
  expect(added.status).toBe(200);
  const cart = await added.json<Cart>();
  expect(
    (
      await postAuth(
        "/api/receiving?shop=lavka",
        { receiving: { mode: "pickup" }, expectedRevision: cart.revision, complete: true },
        f.buyer.headers,
      )
    ).status,
  ).toBe(200);
  const q = await (await postAuth("/api/quote?shop=lavka", {}, f.buyer.headers)).json<{ quoteRevision: string }>();
  const orders = await Promise.all([
    postAuth("/api/checkout?shop=lavka", { quoteRevision: q.quoteRevision, payment: "cash" }, f.buyer.headers),
    postAuth("/api/checkout?shop=lavka", { quoteRevision: q.quoteRevision, payment: "cash" }, f.buyer.headers),
  ]);
  expect(orders.map((r) => r.status).sort()).toEqual([201, 409]);
  const placed = await orders.find((r) => r.status === 201)?.json<{ number: number }>();
  expect(placed).toBeDefined();
  const next = await (
    await postAuth("/api/applications?shop=lavka", { productId: f.product.id, text: "Ещё один торт" }, f.buyer.headers)
  ).json<{ id: string }>();
  expect(next.id).not.toBe(f.id);
  await catalogSql("UPDATE orders SET status='cancelled' WHERE number=?", placed?.number ?? 0);
  const old = await f.history();
  expect(old.open).toBe(false);
  expect(old.entries.at(-1)?.nextApplication).toBe(next.id);
  expect(
    await catalogSql(
      "SELECT id FROM applications WHERE customer=? AND product_id=? AND open=1",
      f.buyer.subject,
      f.product.id,
    ),
  ).toEqual([{ id: next.id }]);
  const repeat = await (await getAuth(`/api/orders/${placed?.number}/repeat?shop=lavka`, f.buyer.headers)).json<{
    lines: { quantity: number; reason?: string }[];
  }>();
  expect(repeat.lines[0]).toMatchObject({ quantity: 0, reason: "Нужно новое предложение" });
});
it("А-12/13/15/19: агрегаты по субъектам, слияние множеством, заметка и независимые фасовки", async () => {
  const p = await applicationProduct(false),
    guest = await applicationBuyer("guest"),
    account = await applicationBuyer();
  const second = crypto.randomUUID();
  await catalogSql(
    "INSERT INTO variants(id,product_id,name,price_minor,stock,visible) VALUES(?,?,'0,5 кг',500,0,1)",
    second,
    p.id,
  );
  for (const [variant, buyer] of [
    [p.variant, guest],
    [second, guest],
    [p.variant, account],
  ] as const) {
    expect(
      (
        await postAuth(
          "/api/restock?shop=lavka",
          { variantId: variant, wave: 0, expectedRevision: 0, selected: true },
          buyer.headers,
        )
      ).status,
    ).toBe(200);
  }
  expect((await catalogSql("SELECT waiting_count FROM products WHERE id=?", p.id))[0]?.waiting_count).toBe(2);
  await runInDurableObject(catalogStub(), (_instance, { storage }) =>
    storage.transactionSync(() => mergeBuyer(storage, guest.subject, account.subject, { id: shop, mediaOrigin: "" })),
  );
  expect((await catalogSql("SELECT waiting_count FROM products WHERE id=?", p.id))[0]?.waiting_count).toBe(1);
  expect(
    (await catalogSql("SELECT waiting_count FROM variants WHERE product_id=? ORDER BY name", p.id)).map(
      (r) => r.waiting_count,
    ),
  ).toEqual([1, 1]);
  await catalogSql("UPDATE variants SET stock=NULL WHERE id=?", p.variant);
  expect((await catalogSql("SELECT waiting_count FROM products WHERE id=?", p.id))[0]?.waiting_count).toBe(1);
  await catalogSql("UPDATE variants SET stock=2 WHERE id=?", second);
  expect((await catalogSql("SELECT waiting_count FROM products WHERE id=?", p.id))[0]?.waiting_count).toBe(0);
  expect(await catalogSql("SELECT 1 FROM restock_asks WHERE variant_id IN (?,?)", p.variant, second)).toHaveLength(0);
});
it("А-17: единая пагинация чатов включает заявки без номера, общие непрочитанные", async () => {
  const f = await applicationFixture();
  await f.offer();
  const list = await (await getAuth("/api/orders/chat?shop=lavka", f.buyer.headers)).json<OrderChatList>();
  const row = list.chats.find((row) => "applicationId" in row && row.applicationId === f.id);
  expect(row).toMatchObject({ applicationId: f.id, preview: "Предложение цены", unread: 1 });
  expect(row).not.toHaveProperty("number");
});
