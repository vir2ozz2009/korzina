import { beforeAll, expect, it } from "vitest";
import { getAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("paginates personal offers rather than dropping results after ten", async () => {
  const shop = "korzina-demo-test2";
  const owner = await sellerFixture(shop);
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,?,?,?)",
    [8605, "telegram:8605", 1, "placed", "unpaid", JSON.stringify(snapshot)],
    shop,
  );
  await getAuth("/api/seller/customers?store=test2", owner.headers);
  const terms = JSON.stringify({
    name: "Личная скидка",
    kind: "automatic",
    discount: { type: "percent", value: 500 },
    scope: { type: "all" },
    confirmed: true,
  });
  for (let i = 0; i < 12; i++) {
    const id = `personal-page-${i}`;
    await shopCatalogSql(
      "INSERT INTO promo_offers(id,revision,state,kind,terms,actor,updated_at) VALUES(?,1,'published','automatic',?,'seller',?)",
      [id, terms, i + 1],
      shop,
    );
    await shopCatalogSql(
      "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at) VALUES(?,?,'next',?)",
      [id, "telegram:8605", i + 1],
      shop,
    );
  }
  const all = await (await getAuth("/api/seller/personal-offers?store=test2", owner.headers)).json<{
    items: { id: string }[];
    nextCursor: string;
    currency: string;
  }>();
  expect(all.currency).toBe("VND");
  expect(all.items).toHaveLength(10);
  expect(all.nextCursor).toBeTruthy();
  const next = await (
    await getAuth(`/api/seller/personal-offers?store=test2&cursor=${encodeURIComponent(all.nextCursor)}`, owner.headers)
  ).json<{ items: { id: string }[] }>();
  expect(new Set([...all.items, ...next.items].map((x) => x.id)).size).toBeGreaterThan(10);
  const general = await (await getAuth("/api/seller/promotions?store=test2", owner.headers)).json<{
    offers: { id: string; personalListing?: { recipientId: string } }[];
  }>();
  const listed = general.offers.filter(({ id }) => id.startsWith("personal-page-"));
  expect(listed.length).toBeGreaterThan(0);
  expect(listed.every((offer) => !!offer.personalListing?.recipientId)).toBe(true);
  const search = await getAuth(
    `/api/seller/personal-offers?store=test2&query=${encodeURIComponent("неизвестный")}`,
    owner.headers,
  );
  expect(await search.json()).toMatchObject({ items: [] });
});
