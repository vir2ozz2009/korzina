import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/durable-sqlite";
import { migrate } from "drizzle-orm/durable-sqlite/migrator";
import { beforeAll, beforeEach, expect, it } from "vitest";
import type { SellerProductPage } from "../../../src/shared/contracts/seller-product-order";
import { migrations } from "../../shop/migrations";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogRequest, catalogSql, catalogStub, resetCatalog } from "../catalog/testing";

const path = "/api/seller/catalog";
let owner: Awaited<ReturnType<typeof sellerFixture>>;
const read = async (query = "", headers = owner.headers, store = "lavka") => {
  const response = await getAuth(`${path}/products?store=${store}${query}`, headers);
  expect(response.status, await response.clone().text()).toBe(200);
  return response.json<SellerProductPage>();
};
const order = (
  action: unknown,
  expectedRevision: number,
  headers = owner.headers,
  key = crypto.randomUUID(),
  store = "lavka",
) =>
  postAuth(
    `${path}/product-order?store=${store}`,
    { action, expectedRevision },
    { ...headers, "Idempotency-Key": key },
  );
const first = (ids: string[]) => ({ kind: "first", ids });
const move = (id: string, beforeId: string | null) => ({ kind: "move", id, beforeId });
const ids = (page: { items: { id: string }[] }) => page.items.map((row) => row.id);
const all = async () => {
  const result = await read();
  let next = result.nextCursor;
  while (next) {
    const page = await read(`&cursor=${encodeURIComponent(next)}`);
    result.items.push(...page.items);
    next = page.nextCursor;
  }
  return result;
};
beforeAll(setupPlatform);
beforeEach(async () => {
  await resetCatalog();
  owner = await sellerFixture("korzina-demo-lavka");
  await catalogSql("UPDATE products SET storefront_position=CAST(substr(id,9) AS INTEGER) WHERE id LIKE 'product-%'");
});

it("СП-09/11/12: first preserves server order, atomically conflicts and replays before revision validation", async () => {
  const initial = await all();
  const selected = [initial.items[3].id, initial.items[1].id];
  const key = crypto.randomUUID();
  const response = await order(first(selected), initial.revision, owner.headers, key);
  expect(response.status, await response.clone().text()).toBe(200);
  const after = await all();
  expect(ids(after)).toEqual([
    initial.items[1].id,
    initial.items[3].id,
    ...ids(initial).filter((id) => !selected.includes(id)),
  ]);
  expect(await (await order(first(selected), initial.revision, owner.headers, key)).json()).toEqual(
    await response.json(),
  );
  expect((await read()).revision).toBe(after.revision);
  expect((await order(first([initial.items[2].id]), initial.revision)).status).toBe(409);
  expect((await order(first([initial.items[2].id]), after.revision, owner.headers, key)).status).toBe(409);
  const noop = await order(first(selected), after.revision);
  expect(await noop.json()).toMatchObject({ revision: after.revision });
  expect(ids(await all())).toEqual(ids(after));
});

it("СП-07/11/13: global move keeps unloaded rows; stale/scope/invalid cursors and all invalid IDs fail", async () => {
  await catalogSql(`WITH RECURSIVE n(v) AS (SELECT 1 UNION ALL SELECT v+1 FROM n WHERE v<24)
    INSERT INTO products(id,name,category_id) SELECT 'order-page-'||v,'Страница '||v,'home' FROM n`);
  const initial = await all();
  const page = await read();
  expect(page.nextCursor).toBeTruthy();
  expect(page.total).toBe(initial.items.length);
  expect(page.offset).toBe(0);
  const second = await read(`&cursor=${encodeURIComponent(page.nextCursor ?? "")}`);
  expect(second.offset).toBe(16);
  const target = initial.items[20].id;
  expect((await order(move(page.items[0].id, target), initial.revision)).status).toBe(200);
  const expected = ids(initial).filter((id) => id !== page.items[0].id);
  expected.splice(expected.indexOf(target), 0, page.items[0].id);
  expect(ids(await all())).toEqual(expected);
  expect(
    (await getAuth(`${path}/products?store=lavka&cursor=${encodeURIComponent(page.nextCursor ?? "")}`, owner.headers))
      .status,
  ).toBe(409);
  const revision = (await read()).revision;
  for (const action of [
    move(target, target),
    move(target, "foreign-id"),
    first([target, "foreign-id"]),
    first([target, target]),
    first([]),
  ])
    expect((await order(action, revision)).status).toBe(400);
  expect((await read()).revision).toBe(revision);
  expect(
    (
      await getAuth(
        `${path}/products?store=test2&cursor=${encodeURIComponent(page.nextCursor ?? "")}`,
        (
          await sellerFixture("korzina-demo-test2")
        ).headers,
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await getAuth(
        `${path}/products?store=lavka&filter=hidden&cursor=${encodeURIComponent(page.nextCursor ?? "")}`,
        owner.headers,
      )
    ).status,
  ).toBe(400);
  expect((await order(move(target, null), revision)).status).toBe(200);
  expect(ids(await all()).at(-1)).toBe(target);
});

it("СП-08/15: both storefront paths partition availability but preserve price/name/search/explicit IDs", async () => {
  const chosen = ["product-13", "product-09", "product-05", "product-01"];
  await catalogSql(
    "UPDATE products SET visible=1,published=1,sale_pause=NULL WHERE id IN (SELECT value FROM json_each(?))",
    JSON.stringify(chosen),
  );
  await catalogSql(
    "UPDATE variants SET stock=20,visible=1,sale_pause=NULL WHERE product_id IN (SELECT value FROM json_each(?))",
    JSON.stringify(chosen),
  );
  await catalogSql(
    "UPDATE products SET category_id='home',brand_id='brand-1' WHERE id IN (SELECT value FROM json_each(?))",
    JSON.stringify(chosen),
  );
  const beforePrices = await catalogSql("SELECT id,price_minor,stock,purchased FROM variants ORDER BY id");
  const sorted = async (sort: string) =>
    (await catalogRequest(`page?scope=all&sort=${sort}`)).json<{ items: { id: string }[]; next: string | null }>();
  const price = ids(await sorted("price-asc")),
    name = ids(await sorted("name"));
  const initial = await read();
  expect((await order(first(chosen), initial.revision)).status).toBe(200);
  expect(ids(await sorted("price-asc"))).toEqual(price);
  expect(ids(await sorted("name"))).toEqual(name);
  const ordered = ids(await read()).slice(0, 4);
  await catalogSql("UPDATE variants SET stock=0 WHERE product_id IN (?,?)", ordered[1], ordered[3]);
  const common = [ordered[0], ordered[2], ordered[1], ordered[3]];
  for (const endpoint of [
    "document?limit=50",
    "page?scope=all",
    "document?limit=50&category=home",
    "page?scope=category:home",
  ]) {
    const data = await (await catalogRequest(endpoint)).json<{ items: { id: string }[] }>();
    expect(ids(data).filter((id) => chosen.includes(id))).toEqual(common);
  }
  await catalogSql("UPDATE catalog_state SET hide_out_of_stock=1 WHERE id=1");
  for (const endpoint of ["document?limit=50", "page?scope=all"]) {
    const data = await (await catalogRequest(endpoint)).json<{ items: { id: string }[] }>();
    expect(ids(data).filter((id) => chosen.includes(id))).toEqual(common.slice(0, 2));
  }
  const afterPrices = await catalogSql("SELECT id,price_minor,stock,purchased FROM variants ORDER BY id");
  expect(afterPrices.map(({ stock: _stock, ...row }) => row)).toEqual(
    beforePrices.map(({ stock: _stock, ...row }) => row),
  );
});

it("СП-10/11: copy/new first, edit/visibility keep place, deletion invalidates revision without reordering survivors", async () => {
  const before = await all();
  const product = await (await getAuth(`${path}/products/product-01?store=lavka`, owner.headers)).json<{
    revision: number;
  }>();
  const copy = await postAuth(
    `${path}/products/product-01/copy?store=lavka`,
    { revision: product.revision },
    owner.headers,
  );
  expect(copy.status).toBe(200);
  const { product: copied } = await copy.json<{ product: { id: string; revision: number } }>();
  expect(ids(await read())[0]).toBe(copied.id);
  expect((await order(first([before.items[2].id]), before.revision)).status).toBe(409);
  const allBefore = ids(await all());
  await postAuth(`${path}/bulk?store=lavka`, { products: [copied], action: { kind: "show" } }, owner.headers);
  expect(ids(await all())).toEqual(allBefore);
  const current = await (await getAuth(`${path}/products/${copied.id}?store=lavka`, owner.headers)).json<{
    id: string;
    revision: number;
  }>();
  expect(
    (
      await postAuth(
        `${path}/bulk?store=lavka`,
        { products: [{ id: current.id, revision: current.revision }], action: { kind: "delete" } },
        owner.headers,
      )
    ).status,
  ).toBe(200);
  expect(ids(await all())).toEqual(ids(before));
});

it("СП-13: current session/right rechecked before replay; reading keeps its existing permission rules, foreign shop never changes", async () => {
  const readonly = await sellerFixture("korzina-demo-lavka", "employee", ["orders"]);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='custom' WHERE shop_id=? AND account_id=?")
    .bind("korzina-demo-lavka", readonly.accountId)
    .run();
  const initial = await read();
  const action = first([initial.items[2].id]);
  expect((await order(action, initial.revision, readonly.headers)).status).toBe(403);
  expect((await getAuth(`${path}/products?store=lavka`, readonly.headers)).status).toBe(403);
  expect((await order(action, initial.revision, owner.headers, crypto.randomUUID(), "test2")).status).toBe(403);
  expect(
    (await postAuth(`${path}/product-order?store=lavka`, { action, expectedRevision: initial.revision })).status,
  ).toBe(401);
  const key = crypto.randomUUID();
  expect((await order(action, initial.revision, owner.headers, key)).status).toBe(200);
  await env.PLATFORM.prepare(
    "UPDATE memberships SET role='employee',team_role='custom',permissions='[\"orders\"]' WHERE shop_id=? AND account_id=?",
  )
    .bind("korzina-demo-lavka", owner.accountId)
    .run();
  expect((await order(action, initial.revision, owner.headers, key)).status).toBe(403);
  expect((await getAuth(`${path}/products?store=lavka`, owner.headers)).status).toBe(403);
});

it("СП-14: repeating journalled initialization keeps the manually saved order", async () => {
  const initial = await read();
  await order(first([initial.items[3].id]), initial.revision);
  const before = await all();
  await runInDurableObject(catalogStub(), (_instance, ctx) => {
    migrate(drizzle(ctx.storage), migrations);
    migrate(drizzle(ctx.storage), migrations);
  });
  expect(await all()).toEqual(before);
});
