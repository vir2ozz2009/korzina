import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { newToken, tokenHash } from "../../auth/tokens";
import { getAuth } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("lists only active personal offers for the signed-in buyer", async () => {
  const shop = "korzina-demo-test2";
  const token = newToken();
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES(?,?,'telegram',?)",
    [await tokenHash(token), "telegram:buyer", Date.now() + 60000],
    shop,
  );
  const terms = {
    name: "Личная скидка",
    kind: "code",
    code: "PERSONAL",
    discount: { type: "fixed", value: 5000 },
    scope: { type: "all" },
    confirmed: true,
    personalLimit: 1,
  };
  await shopCatalogSql(
    "INSERT INTO promo_offers(id,revision,state,kind,code,terms,actor,updated_at) VALUES('buyer-offer',1,'published','code','PERSONAL',?,'test',1)",
    [JSON.stringify(terms)],
    shop,
  );
  await shopCatalogSql(
    "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at) VALUES('buyer-offer','telegram:buyer','next',1)",
    [],
    shop,
  );
  const response = await getAuth("/api/profile/offers?shop=test2", { Authorization: `Bearer ${token}` });
  expect(response.status).toBe(200);
  const body = await response.json<{ items: { id: string; code: string }[] }>();
  expect(body.items).toEqual([expect.objectContaining({ id: "buyer-offer", code: "PERSONAL" })]);
  expect(JSON.stringify(body)).not.toContain("telegram:buyer");
  const publicTerms = { ...terms, name: "Общая акция", code: "PUBLIC", publicInCart: true, confirmed: false };
  await shopCatalogSql(
    "INSERT INTO promo_offers(id,revision,state,kind,code,terms,actor,updated_at) VALUES('public-offer',1,'published','code','PUBLIC',?,'test',1)",
    [JSON.stringify(publicTerms)],
    shop,
  );
  const publicResponse = await getAuth("/api/profile/public-offers?shop=test2", { Authorization: `Bearer ${token}` });
  expect(publicResponse.status).toBe(200);
  const publicOffers = await publicResponse.json<{ items: { id: string; applicable: boolean }[] }>();
  expect(publicOffers.items).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: "public-offer", applicable: false })]),
  );
  expect(publicOffers.items.some(({ id }) => id === "buyer-offer")).toBe(false);
});

it("paginates all available offers for the same buyer", async () => {
  const shop = "korzina-demo-test2";
  const token = newToken();
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES(?,?,'telegram',?)",
    [await tokenHash(token), "telegram:paged", Date.now() + 60000],
    shop,
  );
  const terms = JSON.stringify({
    name: "Личная скидка",
    kind: "automatic",
    discount: { type: "percent", value: 500 },
    scope: { type: "all" },
    confirmed: true,
    personalLimit: 1,
  });
  for (let i = 0; i < 11; i++) {
    const id = `buyer-page-${i}`;
    await shopCatalogSql(
      "INSERT INTO promo_offers(id,revision,state,kind,terms,actor,updated_at) VALUES(?,1,'published','automatic',?,'test',?)",
      [id, terms, i],
      shop,
    );
    await shopCatalogSql(
      "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at) VALUES(?,?,'next',?)",
      [id, "telegram:paged", i],
      shop,
    );
  }
  const headers = { Authorization: `Bearer ${token}` };
  const first = await (await getAuth("/api/profile/offers?shop=test2", headers)).json<{
    items: { id: string }[];
    nextCursor: string;
  }>();
  expect(first.items).toHaveLength(10);
  expect(first.nextCursor).toBeTruthy();
  const next = await (
    await getAuth(`/api/profile/offers?shop=test2&cursor=${encodeURIComponent(first.nextCursor)}`, headers)
  ).json<{ items: { id: string }[] }>();
  expect(next.items).toHaveLength(1);
  expect(new Set([...first.items, ...next.items].map((x) => x.id)).size).toBe(11);
});

it("pages public offers without including personal offers or accepting a cursor for another identity", async () => {
  const shop = "korzina-demo-test2";
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  const tokens = [newToken(), newToken()];
  for (let i = 0; i < tokens.length; i++)
    await shopCatalogSql(
      "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES(?,?,'telegram',?)",
      [await tokenHash(tokens[i]), `telegram:public-page-${i}`, Date.now() + 60000],
      shop,
    );
  for (let i = 0; i < 11; i++) {
    const terms = JSON.stringify({
      name: `Общая ${i}`,
      kind: "automatic",
      discount: { type: "percent", value: 500 },
      scope: { type: "all" },
      confirmed: false,
      publicInCart: true,
    });
    await shopCatalogSql(
      "INSERT INTO promo_offers(id,revision,state,kind,terms,actor,updated_at) VALUES(?,1,'published','automatic',?,'test',?)",
      [`public-page-${i}`, terms, i],
      shop,
    );
  }
  const headers = { Authorization: `Bearer ${tokens[0]}` };
  const first = await (await getAuth("/api/profile/public-offers?shop=test2", headers)).json<{
    items: { id: string }[];
    nextCursor: string;
  }>();
  expect(first.items).toHaveLength(10);
  const url = `/api/profile/public-offers?shop=test2&cursor=${encodeURIComponent(first.nextCursor)}`;
  const second = await (await getAuth(url, headers)).json<{ items: { id: string }[] }>();
  expect(new Set([...first.items, ...second.items].map((item) => item.id)).size).toBeGreaterThan(10);
  expect((await getAuth(url, { Authorization: `Bearer ${tokens[1]}` })).status).toBe(409);
});
