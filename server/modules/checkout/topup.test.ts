import { expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { TopupGoal, TopupTile } from "../../../src/shared/contracts/cart-topup";
import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { cookieFrom, getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { catalogSql } from "../catalog/testing";
import { seller, shop } from "../promo/cart-followup-fixture";
import { buy } from "./testing";

const read = (path: string, Cookie: string, store = "lavka") =>
  getAuth(`/api/checkout/${path}${path.includes("?") ? "&" : "?"}shop=${store}`, { Cookie });
const topup = async (cookie: string, params = "") => {
  const result = await read(`topup?${params}`, cookie);
  expect(result.status).toBe(200);
  expect(result.headers.get("Cache-Control")).toContain("no-store");
  return result.json<{ revision: number; goal: TopupGoal | null; products: TopupTile[] }>();
};
const publish = async (terms: Partial<PromoTerms>) => {
  const { headers } = await sellerFixture(shop);
  const created = await seller(headers, {
    action: "publish",
    revision: 0,
    terms: {
      name: "Выпечка",
      confirmed: false,
      kind: "automatic",
      scope: { type: "all" },
      discount: { type: "percent", value: 1000 },
      ...terms,
    },
  });
  expect(created.status, await created.clone().text()).toBe(200);
};
const pricing = async (minimumMinor = 0) => {
  await catalogSql(
    "UPDATE settings SET value=? WHERE key='purchase_payment'",
    JSON.stringify({ minimumMinor, methods: ["cash"] }),
  );
  await catalogSql(
    "UPDATE settings SET value=? WHERE key='fulfillment'",
    JSON.stringify({
      requiredDetails: [],
      delivery: { mode: "text", tariff: { kind: "fixed", feeMinor: 30000 }, payee: "shop" },
      pickup: { address: "Лесная, 12", hours: "09:00–20:00" },
    }),
  );
  await catalogSql(
    "UPDATE variants SET stock=10,old_price_minor=NULL,visible=1 WHERE id IN ('sku-01','sku-02','sku-03')",
  );
  await catalogSql(
    "UPDATE variants SET price_minor=CASE id WHEN 'sku-01' THEN 200000 WHEN 'sku-02' THEN 49000 ELSE 1000 END WHERE id IN ('sku-01','sku-02','sku-03')",
  );
};
async function buyer(receiving: { mode: "pickup" } | { mode: "delivery"; address: string }) {
  const cookie = cookieFrom(await postAuth("/api/auth/guest?shop=lavka"));
  expect((await buy("cart", { variantId: "sku-01", quantity: 1, expectedRevision: 0 }, cookie)).status).toBe(200);
  expect((await buy("receiving", { receiving, expectedRevision: 1, complete: true }, cookie)).status).toBe(200);
  return cookie;
}

it("А-01/03/05/08/09: доставка, остаток, повтор, свежий выбор получения", async () => {
  await pricing();
  await publish({ delivery: true, minimumMinor: 250000, discount: { type: "fixed", value: 0 } });
  const cookie = await buyer({ mode: "delivery", address: "Лесная, 12" });
  const initial = await topup(cookie);
  expect(initial.goal).toMatchObject({ kind: "delivery", baseMinor: 200000, missingMinor: 50000 });
  const first = { variantId: "sku-02", quantity: 1, expectedRevision: initial.revision, topup: initial.goal?.id };
  const key = crypto.randomUUID();
  const added = await buy("cart", first, cookie, key);
  expect(added.status, await added.clone().text()).toBe(200);
  const confirmed = await added.json<Cart>();
  const replay = await buy("cart", first, cookie, key);
  expect(await replay.json()).toEqual(confirmed);
  const remaining = await topup(cookie);
  expect(remaining.goal).toMatchObject({ kind: "delivery", baseMinor: 249000, missingMinor: 1000 });
  const reached = await buy(
    "cart",
    {
      variantId: "sku-03",
      quantity: 1,
      expectedRevision: remaining.revision,
      topup: remaining.goal?.id,
    },
    cookie,
  );
  expect(reached.status).toBe(200);
  expect(await reached.json<Cart>()).toMatchObject({ delivery: { feeMinor: 0 }, totalMinor: 250000 });
  expect((await topup(cookie)).goal).toBeNull();
  const current = (await topup(cookie)).revision;
  expect(
    (await buy("receiving", { receiving: { mode: "pickup" }, expectedRevision: current, complete: true }, cookie))
      .status,
  ).toBe(200);
  const pickup = await topup(cookie);
  expect(pickup.goal).toBeNull();
  expect((await buy("cart", { ...first, quantity: 2, expectedRevision: pickup.revision }, cookie)).status).toBe(409);
});

it("А-02/04/10/12/15: SKU акции, область после порога, минимум самовывоза и изоляция", async () => {
  await pricing(210000);
  await publish({ minimumMinor: 249000, scope: { type: "variants", ids: ["sku-01", "sku-02"] } });
  const pickup = await buyer({ mode: "pickup" });
  expect((await topup(pickup)).goal).toMatchObject({ kind: "minimum", baseMinor: 200000, missingMinor: 10000 });
  const cookie = await buyer({ mode: "delivery", address: "Лесная, 12" });
  const minimum = await topup(cookie);
  expect(minimum.goal?.kind).toBe("minimum");
  await buy("cart", { variantId: "sku-03", quantity: 10, expectedRevision: minimum.revision }, cookie);
  const discount = await topup(cookie);
  expect(discount.goal).toMatchObject({ kind: "discount", baseMinor: 200000, missingMinor: 49000 });
  const ids = discount.products.flatMap(({ offers }) => offers.map(({ id }) => id)).sort();
  expect(ids).toEqual(["sku-02"]);
  expect(discount.products[0].variantCount).toBe(2);
  const variantPath = new URLSearchParams({ goal: discount.goal?.id ?? "", product: discount.products[0].tile.id });
  const variants = (await topup(cookie, variantPath.toString())).products[0].offers.map(({ id }) => id).sort();
  expect(variants).toEqual(["sku-01", "sku-02"]);
  expect(
    (
      await buy(
        "cart",
        {
          variantId: "sku-03",
          quantity: 11,
          expectedRevision: discount.revision,
          topup: discount.goal?.id,
        },
        cookie,
      )
    ).status,
  ).toBe(409);
  const reached = await buy(
    "cart",
    {
      variantId: "sku-02",
      quantity: 1,
      expectedRevision: discount.revision,
      topup: discount.goal?.id,
    },
    cookie,
  );
  expect(reached.status).toBe(200);
  expect(await reached.json<Cart>()).toMatchObject({ adjustments: [{ amount: -24900 }] });
  const scoped = `offer=${encodeURIComponent(discount.goal?.offer ?? "")}`;
  const browse = await topup(cookie, scoped);
  expect(browse.products.flatMap(({ offers }) => offers.map(({ id }) => id)).sort()).toEqual(variants);
  const foreign = await read(`topup?${scoped}`, cookie, "test2");
  expect((await foreign.json<{ products: TopupTile[] }>()).products).toEqual([]);
});

it("А-11: полный отбор даёт 20 разных товаров и удерживает ранее показанный порядок", async () => {
  await pricing();
  await publish({ delivery: true, minimumMinor: 250000, discount: { type: "fixed", value: 0 } });
  await catalogSql(
    `WITH RECURSIVE numbers(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM numbers WHERE n<30)
     INSERT INTO products (id,name,category_id,visible,published)
     SELECT 'topup-p-'||n,'Товар '||n,'home',1,1 FROM numbers`,
  );
  await catalogSql(
    `WITH RECURSIVE numbers(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM numbers WHERE n<30)
     INSERT INTO variants(id,product_id,name,price_minor,visible,stock)
     SELECT 'topup-v-'||n,'topup-p-'||n,'1 шт.',50000+(30-n)*100,1,10 FROM numbers`,
  );
  const cookie = await buyer({ mode: "delivery", address: "Лесная, 12" });
  const initial = await topup(cookie);
  const order = initial.products.map(({ tile }) => tile.id);
  expect(new Set(order).size).toBe(20);
  expect(order.slice(0, 3)).toEqual(["topup-p-30", "topup-p-29", "topup-p-28"]);
  expect(
    (
      await buy(
        "cart",
        {
          variantId: "sku-02",
          quantity: 1,
          expectedRevision: initial.revision,
          topup: initial.goal?.id,
        },
        cookie,
      )
    ).status,
  ).toBe(200);
  const next = await topup(cookie, new URLSearchParams({ order: order.join(",") }).toString());
  expect(next.products.map(({ tile }) => tile.id)).toEqual(order);
});
