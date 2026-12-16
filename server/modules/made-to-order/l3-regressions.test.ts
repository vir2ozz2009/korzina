import { beforeAll, expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { OrderChatList } from "../../../src/shared/contracts/order-chat";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { setupCheckout } from "../checkout/testing";
import { applicationFixture, applicationProduct, shop } from "./testing";

beforeAll(async () => {
  await setupPlatform();
  await setupCheckout();
});

async function purchase(mixed = false) {
  const f = await applicationFixture();
  const offer = await (await f.offer()).json<{ id: string }>();
  const cart = await (
    await postAuth(
      "/api/cart?shop=lavka",
      { variantId: `offer:${offer.id}`, quantity: 1, expectedRevision: 0 },
      f.buyer.headers,
    )
  ).json<Cart>();
  expect(
    (
      await postAuth(
        "/api/receiving?shop=lavka",
        { receiving: { mode: "pickup" }, expectedRevision: cart.revision, complete: true },
        f.buyer.headers,
      )
    ).status,
  ).toBe(200);
  const regular = mixed ? await applicationProduct(false) : undefined;
  if (regular) {
    await catalogSql("UPDATE variants SET stock=2 WHERE id=?", regular.variant);
    const current = await (await getAuth("/api/cart?shop=lavka", f.buyer.headers)).json<Cart>();
    expect(
      (
        await postAuth(
          "/api/cart?shop=lavka",
          { variantId: regular.variant, quantity: 1, expectedRevision: current.revision },
          f.buyer.headers,
        )
      ).status,
    ).toBe(200);
  }
  const quote = await (await postAuth("/api/quote?shop=lavka", {}, f.buyer.headers)).json<{ quoteRevision: string }>();
  const response = await postAuth(
    "/api/checkout?shop=lavka",
    { quoteRevision: quote.quoteRevision, payment: "cash" },
    f.buyer.headers,
  );
  expect(response.status).toBe(201);
  const order = await response.json<{ number: number }>();
  return { ...f, usedOffer: offer, quote, order, regular };
}

it("D-MTO-L3-02: закрытая оформлением заявка в основном списке обеих сторон до завершения заказа", async () => {
  const f = await purchase();
  const lists = async (active: boolean) => {
    for (const [path, headers] of [
      ["/api/orders/chat?shop=lavka", f.buyer.headers],
      ["/api/seller/chat?store=lavka", f.seller.headers],
    ] as const) {
      const response = await getAuth(path, headers);
      expect(response.status, await response.clone().text()).toBe(200);
      const result = await response.json<OrderChatList>();
      expect(result.chats.find((row) => "applicationId" in row && row.applicationId === f.id)).toMatchObject({
        writable: active,
      });
    }
  };
  await lists(true);
  expect(await f.history()).toMatchObject({ open: false, offerId: null, currentOrder: f.order.number });
  expect((await f.offer()).status).toBe(409);
  await catalogSql("UPDATE orders SET status='completed' WHERE number=?", f.order.number);
  await lists(false);
  // No payment is fabricated: only isolated fixture data exercises grouping.
  expect((await catalogSql("SELECT payment_status FROM orders WHERE number=?", f.order.number))[0]).toMatchObject({
    payment_status: "unpaid",
  });
});

it("R2: после штатной отмены сервер отвергает именно использованное предложение раньше проверки пустой корзины", async () => {
  const f = await purchase();
  const cancelled = await postAuth(
    `/api/orders/${f.order.number}/cancel?shop=lavka`,
    { expectedVersion: 0 },
    f.buyer.headers,
  );
  expect(cancelled.status).toBe(200);
  expect(await f.history()).toMatchObject({ id: f.id, open: true, offerId: null, currentOrder: f.order.number });
  expect(
    (await catalogSql("SELECT used_order FROM application_offers WHERE id=?", f.usedOffer.id))[0]?.used_order,
  ).toBe(f.order.number);
  const countBefore = await catalogSql("SELECT count(*) AS n FROM orders WHERE customer=?", f.buyer.subject);
  for (let retry = 0; retry < 2; retry++) {
    const stale = await postAuth(
      "/api/checkout?shop=lavka",
      { quoteRevision: f.quote.quoteRevision, payment: "cash" },
      f.buyer.headers,
    );
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({
      error: { code: "QUOTE_CHANGED", message: "Предложение изменилось. Откройте чат" },
    });
  }
  expect(await catalogSql("SELECT count(*) AS n FROM orders WHERE customer=?", f.buyer.subject)).toEqual(countBefore);
  expect(
    (
      await postAuth(
        "/api/cart?shop=lavka",
        { variantId: `offer:${f.usedOffer.id}`, quantity: 1, expectedRevision: 2 },
        f.buyer.headers,
      )
    ).status,
  ).toBe(409);
});

type Photo = { src: string; srcSet: string; original: { src: string } } | null;
type PhotoPayload = {
  lines: { image: Photo }[];
  image: Photo;
  orders: { images: Photo[] }[];
  chats: { applicationId?: string; image: Photo }[];
};
it("BUG-043: нет фото → A → B в уже созданном заказе обеих сторон/корзине/заявке, снимок неизменен", async () => {
  const f = await purchase(true),
    owner = await sellerFixture(shop);
  const before = await catalogSql(
    "SELECT snapshot,version,payment_status,status FROM orders WHERE number=?",
    f.order.number,
  );
  const imagePaths = async (id: string | null) => {
    for (const [path, headers, pick] of [
      [`/api/orders/${f.order.number}?shop=lavka`, f.buyer.headers, (v: PhotoPayload) => v.lines[0].image],
      [`/api/checkout/orders/${f.order.number}?shop=lavka`, f.buyer.headers, (v: PhotoPayload) => v.lines[0].image],
      [`/api/seller/orders/${f.order.number}?store=lavka`, owner.headers, (v: PhotoPayload) => v.lines[0].image],
      [f.path, f.buyer.headers, (v: PhotoPayload) => v.image],
      ["/api/orders?shop=lavka&tab=active", f.buyer.headers, (v: PhotoPayload) => v.orders[0].images[0]],
      [
        "/api/orders/chat?shop=lavka",
        f.buyer.headers,
        (v: PhotoPayload) => v.chats.find((r) => r.applicationId === f.id)?.image,
      ],
    ] as const) {
      const response = await getAuth(path, headers);
      expect(response.status, path).toBe(200);
      const photo = pick(await response.json<PhotoPayload>());
      if (!id) expect(photo, path).toBeNull();
      else {
        expect(photo?.src, path).toContain(`/${shop}/${id}/original-800.webp`);
        expect(photo?.srcSet).toContain("1600w");
        expect(photo?.original.src).toContain(`/${id}/original.webp`);
      }
    }
  };
  await imagePaths(null);
  for (const id of [crypto.randomUUID(), crypto.randomUUID()]) {
    await catalogSql(
      "INSERT INTO media(id,owner,purpose,status,ready,bytes,mime,request_key,fingerprint,created_at) VALUES(?,'test','product','attached',1,30,'image/webp',?,'test',?)",
      id,
      id,
      Date.now(),
    );
    for (const productId of [f.product.id, f.regular?.id].filter((value) => value !== undefined)) {
      await catalogSql("DELETE FROM product_photos WHERE product_id=?", productId);
      await catalogSql("INSERT INTO product_photos(product_id,media_id,position) VALUES(?,?,0)", productId, id);
    }
    await imagePaths(id);
    expect(
      await catalogSql("SELECT snapshot,version,payment_status,status FROM orders WHERE number=?", f.order.number),
    ).toEqual(before);
  }
  // Newly hidden sources cannot expose their new photo through an old order.
  await catalogSql("UPDATE products SET visible=0 WHERE id=?", f.product.id);
  const hidden = await (await getAuth(`/api/orders/${f.order.number}?shop=lavka`, f.buyer.headers)).json<{
    lines: { productId: string; image: unknown }[];
  }>();
  expect(hidden.lines.find((line) => line.productId === f.product.id)?.image).toBeNull();
  expect((await getAuth(`/api/orders/${f.order.number}?shop=test2`, f.buyer.headers)).status).not.toBe(200);
});
