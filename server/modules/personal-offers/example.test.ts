import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("previews a personal offer without creating an order or reserving it", async () => {
  const shop = "korzina-demo-test2";
  const seller = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "UPDATE variants SET price_minor=100000,old_price_minor=NULL,stock=10,visible=1 WHERE id='sku-01'",
    [],
    shop,
  );
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(9601,'telegram:9601',1,'placed','unpaid',?)",
    [JSON.stringify({ ...snapshot, customerName: "Пример", customerNameKey: "пример" })],
    shop,
  );
  const list = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("пример")}`, seller.headers)
  ).json<{ items: { id: string }[] }>();
  const groupExample = await postAuth(
    "/api/seller/personal-offers/example-recipient?store=test2",
    { selection: { type: "ids", ids: [list.items[0].id] } },
    seller.headers,
  );
  expect(groupExample.status).toBe(200);
  expect(await groupExample.json()).toMatchObject({ recipient: { id: list.items[0].id, displayName: "Пример" } });
  const sourceUrl = `/api/seller/personal-offers/example-source?store=test2&recipientId=${list.items[0].id}`;
  expect(await (await getAuth(sourceUrl, seller.headers)).json()).toMatchObject({
    lines: [{ variantId: "sku-01", quantity: 1 }],
  });
  const manager = await sellerFixture(shop, "employee", []);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE shop_id=? AND account_id=?")
    .bind(shop, manager.accountId)
    .run();
  expect(await (await getAuth(sourceUrl, manager.headers)).json()).toEqual({ lines: [] });
  expect((await getAuth("/api/seller/customers?store=test2", manager.headers)).status).toBe(403);
  const audience = await getAuth("/api/seller/personal-offers/audience?store=test2", manager.headers);
  expect(audience.status).toBe(200);
  const audienceData = await audience.json<{ items: Record<string, unknown>[] }>();
  expect(audienceData.items[0]).toMatchObject({ id: list.items[0].id, displayName: "Пример", confirmed: true });
  expect(audienceData.items[0]).not.toHaveProperty("lastOrderAt");
  expect(audienceData.items[0]).not.toHaveProperty("inProgress");

  const draft = {
    recipientId: list.items[0].id,
    goal: "next",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    minimumMinor: 0,
    throughDate: null,
  };
  const result = await postAuth(
    "/api/seller/personal-offers/example?store=test2",
    { draft, lines: [{ variantId: "sku-01", quantity: 1 }] },
    seller.headers,
  );
  expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({ before: { totalMinor: 100000 }, after: { totalMinor: 90000 } });
  const codeDraft = { ...draft, kind: "code" };
  const noCode = await postAuth(
    "/api/seller/personal-offers/example?store=test2",
    { draft: codeDraft, lines: [{ variantId: "sku-01", quantity: 1 }], enteredCode: null },
    seller.headers,
  );
  expect(await noCode.json()).toMatchObject({ after: { totalMinor: 100000 } });
  const withCode = await postAuth(
    "/api/seller/personal-offers/example?store=test2",
    { draft: codeDraft, lines: [{ variantId: "sku-01", quantity: 1 }], enteredCode: "EXAMPLE" },
    seller.headers,
  );
  expect(await withCode.json()).toMatchObject({ after: { totalMinor: 90000 } });
  const issued = await postAuth(
    "/api/seller/personal-offers?store=test2",
    { ...draft, goal: "permanent", discount: { type: "percent", value: 2000 } },
    seller.headers,
  );
  expect(issued.status).toBe(200);
  const groupQuote = await postAuth(
    "/api/seller/personal-offers/example?store=test2",
    { draft, lines: [{ variantId: "sku-01", quantity: 1 }] },
    manager.headers,
  );
  expect(groupQuote.status).toBe(200);
  expect(await groupQuote.json()).toMatchObject({
    before: { totalMinor: 80000 },
    after: { totalMinor: 80000, adjustments: [{ label: "Личная скидка", amount: -20000 }] },
    winner: { label: "Личная скидка 20%" },
  });
  const onlyDraft = await postAuth(
    "/api/seller/personal-offers/example?store=test2",
    { draft, draftOnly: true, lines: [{ variantId: "sku-01", quantity: 1 }] },
    seller.headers,
  );
  expect(onlyDraft.status).toBe(200);
  expect(await onlyDraft.json()).toMatchObject({ before: { totalMinor: 100000 }, after: { totalMinor: 90000 } });
  const belowMinimum = await postAuth(
    "/api/seller/personal-offers/example?store=test2",
    { draft: { ...draft, minimumMinor: 200000 }, draftOnly: true, lines: [{ variantId: "sku-01", quantity: 1 }] },
    seller.headers,
  );
  expect(await belowMinimum.json()).toMatchObject({
    after: { totalMinor: 100000 },
    draftProblem: { reason: "minimum", missingMinor: 100000 },
  });
  await shopCatalogSql("UPDATE variants SET old_price_minor=120000 WHERE id='sku-01'", [], shop);
  const ineligible = await postAuth(
    "/api/seller/personal-offers/example?store=test2",
    { draft, draftOnly: true, lines: [{ variantId: "sku-01", quantity: 1 }] },
    seller.headers,
  );
  expect(await ineligible.json()).toMatchObject({
    after: { totalMinor: 90000, adjustments: [{ amount: -10000 }] },
  });
  const realRules = await postAuth(
    "/api/seller/personal-offers/example?store=test2",
    { draft, lines: [{ variantId: "sku-01", quantity: 1 }] },
    seller.headers,
  );
  expect(await realRules.json()).toMatchObject({ after: { totalMinor: 100000, adjustments: [] } });
  await shopCatalogSql("UPDATE variants SET old_price_minor=NULL WHERE id='sku-01'", [], shop);
  expect(await shopCatalogSql("SELECT COUNT(*) AS n FROM orders", [], shop)).toEqual([{ n: 1 }]);
  expect(await shopCatalogSql("SELECT COUNT(*) AS n FROM promo_offers", [], shop)).toEqual([{ n: 1 }]);
  await shopCatalogSql(
    "UPDATE variants SET price_minor=100000,old_price_minor=NULL,stock=10,visible=1 WHERE id='sku-02'",
    [],
    shop,
  );
  const bundle = await postAuth(
    "/api/seller/promotions?store=test2",
    {
      action: "publish",
      revision: 0,
      terms: {
        name: "Комплект",
        kind: "automatic",
        confirmed: false,
        discount: { type: "fixed", value: 0 },
        scope: { type: "all" },
        group: {
          type: "bundle",
          priceMinor: 120000,
          limit: null,
          components: [
            { variantId: "sku-01", quantity: 1 },
            { variantId: "sku-02", quantity: 1 },
          ],
        },
      },
    },
    seller.headers,
  );
  expect(bundle.status).toBe(200);
  const bundleQuote = await postAuth(
    "/api/seller/personal-offers/example?store=test2",
    {
      draft,
      lines: [
        { variantId: "sku-01", quantity: 1 },
        { variantId: "sku-02", quantity: 1 },
      ],
    },
    seller.headers,
  );
  expect(await bundleQuote.json()).toMatchObject({ before: { totalMinor: 120000 }, after: { totalMinor: 120000 } });
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(9602,'telegram:9602',2,'placed','unpaid',?)",
    [JSON.stringify({ ...snapshot, customerName: "Второй", customerNameKey: "второй" })],
    shop,
  );
  const updated = await (await getAuth("/api/seller/customers?store=test2", seller.headers)).json<{
    items: { id: string; displayName: string }[];
    revision: string;
    filterDate: string;
  }>();
  const second = updated.items.find((item) => item.displayName === "Второй");
  expect(second).toBeDefined();
  const selection = { type: "ids", ids: [list.items[0].id, second?.id] };
  const sample = await postAuth(
    "/api/seller/personal-offers/example-recipient?store=test2",
    { selection },
    manager.headers,
  );
  expect(await sample.json()).toEqual({ recipient: { id: second?.id, displayName: "Второй" } });
  const allSample = await postAuth(
    "/api/seller/personal-offers/example-recipient?store=test2",
    {
      selection: {
        type: "all",
        inactiveDays: null,
        query: "пример",
        revision: updated.revision,
        filterDate: updated.filterDate,
      },
    },
    manager.headers,
  );
  expect(await allSample.json()).toEqual({ recipient: { id: list.items[0].id, displayName: "Пример" } });
  const stale = await postAuth(
    "/api/seller/personal-offers/example-recipient?store=test2",
    {
      selection: { type: "all", inactiveDays: null, query: "", revision: "stale", filterDate: updated.filterDate },
    },
    manager.headers,
  );
  expect(stale.status).toBe(409);
  for (let i = 0; i < 12; i++) {
    await shopCatalogSql(
      "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,'placed','unpaid',?)",
      [
        9700 + i,
        `telegram:sample-${i}`,
        100 + i,
        JSON.stringify({ ...snapshot, customerName: `Группа ${i}`, customerNameKey: `группа ${i}` }),
      ],
      shop,
    );
  }
  const audienceUrl = `/api/seller/personal-offers/audience?store=test2&query=${encodeURIComponent("группа")}`;
  const firstPage = await (await getAuth(audienceUrl, manager.headers)).json<{
    items: Record<string, unknown>[];
    nextCursor: string;
  }>();
  expect(firstPage.items).toHaveLength(10);
  expect(JSON.parse(firstPage.nextCursor)).not.toHaveProperty("last");
  const nextPage = await (
    await getAuth(`${audienceUrl}&cursor=${encodeURIComponent(firstPage.nextCursor)}`, manager.headers)
  ).json<{ items: Record<string, unknown>[] }>();
  expect(nextPage.items).toHaveLength(2);
  expect(nextPage.items.every((item) => !("lastOrderAt" in item) && !("inProgress" in item))).toBe(true);
});
