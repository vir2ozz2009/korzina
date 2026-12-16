import { beforeAll, expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { ApplicationHistory, RestockState } from "../../../src/shared/contracts/made-to-order";
import { customerCookie } from "../../auth/cookies";
import { newToken, tokenHash } from "../../auth/tokens";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { setupCheckout } from "../checkout/testing";

beforeAll(setupPlatform);
const shop = "korzina-demo-lavka";
async function session(kind = "telegram") {
  const token = newToken(),
    subject = `${kind}:${crypto.randomUUID()}`;
  await catalogSql(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES(?,?,?,?)",
    await tokenHash(token),
    subject,
    kind,
    Date.now() + 86400000,
  );
  return { subject, headers: { Cookie: `${customerCookie(shop)}=${token}` } };
}
async function product(made = true) {
  const id = crypto.randomUUID(),
    variant = crypto.randomUUID();
  await catalogSql("INSERT INTO categories(id,name) VALUES(?,'Тест')", id);
  await catalogSql(
    "INSERT INTO products(id,name,category_id,published,visible,made_to_order) VALUES(?,'Блинный торт',?,1,1,?)",
    id,
    id,
    Number(made),
  );
  await catalogSql(
    "INSERT INTO variants(id,product_id,name,price_minor,stock,visible) VALUES(?,?,'1 кг',1000,0,1)",
    variant,
    id,
  );
  return { id, variant };
}
it("А-01/02/03/10: одна заявка, право chat, версии цены, история/прочтение и изоляция", async () => {
  const p = await product(),
    buyer = await session(),
    other = await session(),
    seller = await sellerFixture(shop, "employee", ["chat"]);
  const body = { productId: p.id, text: "Торт с ягодами" },
    headers = { ...buyer.headers, "Idempotency-Key": crypto.randomUUID() };
  const first = await postAuth("/api/applications?shop=lavka", body, headers);
  expect(first.status).toBe(200);
  const { id } = await first.json<{ id: string }>();
  expect(await (await postAuth("/api/applications?shop=lavka", body, headers)).json()).toEqual({ id });
  expect(await (await postAuth("/api/applications?shop=lavka", body, buyer.headers)).json()).toEqual({ id });
  const path = `/api/applications/${id}?shop=lavka`,
    sellerPath = `/api/seller/applications/${id}`;
  expect((await getAuth(path, other.headers)).status).toBe(403);
  const history = await (await getAuth(path, buyer.headers)).json<ApplicationHistory>();
  expect(history.entries).toHaveLength(1);
  const offer = await postAuth(
    `${sellerPath}/offer?store=lavka`,
    { expectedRevision: history.revision, amountMinor: 320000, description: "С ягодами, 2 кг" },
    seller.headers,
  );
  expect(offer.status).toBe(200);
  expect(
    (
      await postAuth(
        `${sellerPath}/offer?store=lavka`,
        { expectedRevision: history.revision, amountMinor: 350000, description: "Новая цена" },
        seller.headers,
      )
    ).status,
  ).toBe(409);
  const next = await (await getAuth(path, buyer.headers)).json<ApplicationHistory>();
  expect(next.entries.at(-1)?.offer?.amountMinor).toBe(320000);
  expect(next.unread).toBe(1);
  expect(
    (await postAuth(`/api/applications/${id}/read?shop=lavka`, { through: next.entries.at(-1)?.id }, buyer.headers))
      .status,
  ).toBe(200);
  expect((await (await getAuth(path, buyer.headers)).json<ApplicationHistory>()).unread).toBe(0);
  expect(
    (
      await postAuth(
        `/api/applications/${id}/offer?shop=lavka`,
        { expectedRevision: next.revision, amountMinor: 1, description: "Цена" },
        buyer.headers,
      )
    ).status,
  ).toBe(403);
});
it("А-04/05/06/09: предложение quantity=1, замена блокирует старую строку, оформление и отмена", async () => {
  await setupCheckout();
  const p = await product(),
    buyer = await session(),
    seller = await sellerFixture(shop);
  const create = await postAuth("/api/applications?shop=lavka", { productId: p.id, text: "Торт" }, buyer.headers);
  const { id } = await create.json<{ id: string }>();
  const path = `/api/applications/${id}?shop=lavka`;
  const history = await (await getAuth(path, buyer.headers)).json<ApplicationHistory>();
  const quote = await postAuth(
    `/api/seller/applications/${id}/offer?store=lavka`,
    { expectedRevision: history.revision, amountMinor: 320000, description: "С ягодами" },
    seller.headers,
  );
  const offer = await quote.json<{ id: string }>();
  const add = () =>
    postAuth(
      "/api/cart?shop=lavka",
      { variantId: `offer:${offer.id}`, quantity: 1, expectedRevision: 0 },
      buyer.headers,
    );
  const cartResponse = await add();
  expect(cartResponse.status, await cartResponse.clone().text()).toBe(200);
  const cart = await cartResponse.json<Cart>();
  expect(cart.lines[0]).toMatchObject({
    quantity: 1,
    priceMinor: 320000,
    offer: { applicationId: id, offerId: offer.id },
  });
  expect(
    (
      await postAuth(
        "/api/cart?shop=lavka",
        { variantId: `offer:${offer.id}`, quantity: 2, expectedRevision: cart.revision },
        buyer.headers,
      )
    ).status,
  ).toBe(400);
  const receiving = await postAuth(
    "/api/receiving?shop=lavka",
    { receiving: { mode: "pickup" }, expectedRevision: cart.revision, complete: true },
    buyer.headers,
  );
  expect(receiving.status).toBe(200);
  const q = await postAuth("/api/quote?shop=lavka", {}, buyer.headers);
  expect(q.status).toBe(200);
  const { quoteRevision } = await q.json<{ quoteRevision: string }>();
  const placed = await postAuth("/api/checkout?shop=lavka", { quoteRevision, payment: "cash" }, buyer.headers);
  expect(placed.status).toBe(201);
  const order = await placed.json<{ number: number }>();
  expect(await (await getAuth(path, buyer.headers)).json<ApplicationHistory>()).toMatchObject({
    open: false,
    currentOrder: order.number,
  });
  expect((await add()).status).not.toBe(200);
  await catalogSql("UPDATE orders SET status='cancelled' WHERE number=?", order.number);
  const reopened = await (await getAuth(path, buyer.headers)).json<ApplicationHistory>();
  expect(reopened).toMatchObject({ open: true, offerId: null });
  expect(reopened.entries.at(-1)?.kind).toBe("cancelled");
  expect((await catalogSql("SELECT stock FROM variants WHERE id=?", p.variant))[0]?.stock).toBe(0);
});
it("А-11/12/13/15/16/19: версии просьбы, объединение и волны всех источников остатка", async () => {
  const p = await product(false),
    guest = await session("guest");
  const read = () => getAuth(`/api/restock?shop=lavka&ids=${p.variant}`, guest.headers);
  const state = (await (await read()).json<{ items: RestockState[] }>()).items[0];
  const select = { variantId: p.variant, wave: state.wave, expectedRevision: state.revision, selected: true };
  const headers = { ...guest.headers, "Idempotency-Key": crypto.randomUUID() };
  const selected = await postAuth("/api/restock?shop=lavka", select, headers);
  expect(selected.status).toBe(200);
  expect(await (await postAuth("/api/restock?shop=lavka", select, headers)).json()).toEqual(await selected.json());
  expect((await postAuth("/api/restock?shop=lavka", { ...select, selected: false }, guest.headers)).status).toBe(409);
  const seller = await sellerFixture(shop);
  const data = await (await getAuth(`/api/seller/catalog/products/${p.id}?store=lavka`, seller.headers)).json<{
    waitingCount: number;
    variants: { waitingCount: number }[];
  }>();
  expect(data.waitingCount).toBe(1);
  await catalogSql("UPDATE products SET visible=0 WHERE id=?", p.id);
  await catalogSql("UPDATE variants SET stock=2 WHERE id=?", p.variant);
  expect(await catalogSql("SELECT selected FROM restock_asks WHERE variant_id=?", p.variant)).toHaveLength(1);
  await catalogSql("UPDATE products SET visible=1 WHERE id=?", p.id);
  expect(await catalogSql("SELECT 1 FROM restock_asks WHERE variant_id=?", p.variant)).toHaveLength(0);
  const after = (await (await read()).json<{ items: RestockState[] }>()).items[0];
  expect(after).toMatchObject({ selected: false, wave: 1 });
  await catalogSql("UPDATE variants SET stock=5 WHERE id=?", p.variant);
  expect((await (await read()).json<{ items: RestockState[] }>()).items[0].wave).toBe(1);
});
