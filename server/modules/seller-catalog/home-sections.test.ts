import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import type { HomeSections } from "../../../src/shared/contracts/home-sections";
import { materialDraft } from "../../../src/shared/contracts/materials";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";

beforeAll(setupPlatform);
const path = "/api/seller/catalog/home-sections?store=lavka";
type Settings = { sections: HomeSections; revision: number };
const document = async (query = "") =>
  (await getAuth(`/api/catalog/document?shop=lavka${query}`)).json<{
    categories: { id: string }[];
    catalogVersion: number;
  }>();

it("CAT-HOME: независимые ленты, ревизии, повтор, права, кеш и сохранность прямых входов", async () => {
  const owner = await sellerFixture("korzina-demo-lavka");
  const editor = await sellerFixture("korzina-demo-lavka", "employee", ["products"]);
  const viewer = await sellerFixture("korzina-demo-lavka", "employee", ["stock"]);
  for (const account of [editor, viewer])
    await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE account_id=?")
      .bind(account.accountId)
      .run();
  expect((await getAuth(path)).status).toBe(401);
  expect((await getAuth(path, viewer.headers)).status).toBe(403);
  expect(
    (await postAuth(path, { sections: { categories: false, collections: false }, expectedRevision: 0 }, viewer.headers))
      .status,
  ).toBe(403);
  expect((await getAuth(path.replace("lavka", "test2"), owner.headers)).status).toBe(403);
  expect(await (await getAuth(path, editor.headers)).json()).toMatchObject({
    sections: { categories: true, collections: true },
    revision: 0,
  });
  const collectionResponse = await postAuth(
    "/api/seller/materials/collections?store=lavka",
    { ...materialDraft.parse({ title: "К завтраку", products: ["product-01"] }), publish: true },
    owner.headers,
  );
  expect(collectionResponse.status, await collectionResponse.clone().text()).toBe(200);
  const collection = await collectionResponse.json<{ id: string }>();
  const bannerResponse = await postAuth(
    "/api/seller/materials/banners?store=lavka",
    { ...materialDraft.parse({ title: "Завтрак", action: "collection", targetId: collection.id }), publish: true },
    owner.headers,
  );
  expect(bannerResponse.status).toBe(200);
  const before = await document("&home=1&limit=1");
  expect(before.categories.length).toBeGreaterThan(0);
  // Prime both cache variants under the same old catalog version.
  await document(`&home=1&limit=1&version=${before.catalogVersion}`);
  const input = { sections: { categories: false, collections: true }, expectedRevision: 0 };
  const headers = { ...editor.headers, "Idempotency-Key": crypto.randomUUID() };
  const response = await postAuth(path, input, headers);
  expect(response.status, await response.clone().text()).toBe(200);
  const saved = await response.json<Settings>();
  expect(saved).toMatchObject({ sections: input.sections, revision: 1 });
  expect(await (await postAuth(path, input, headers)).json()).toEqual(saved);
  expect((await postAuth(path, { ...input, sections: { categories: true, collections: true } }, headers)).status).toBe(
    409,
  );
  expect((await postAuth(path, input, owner.headers)).status).toBe(409);
  const hidden = await document("&home=1&limit=1");
  expect(hidden.categories).toEqual([]);
  expect(hidden.catalogVersion).toBeGreaterThan(before.catalogVersion);
  expect((await document(`&home=1&limit=1&version=${hidden.catalogVersion}`)).categories).toEqual([]);
  expect((await document(`&limit=1&version=${hidden.catalogVersion}`)).categories.length).toBeGreaterThan(0);
  expect((await document()).categories).toEqual(before.categories);
  expect((await getAuth(`/api/catalog/page?scope=category:${before.categories[0].id}&shop=lavka`)).status).toBe(200);
  const home = () =>
    getAuth("/api/materials/home?shop=lavka").then((r) =>
      r.json<{ collections: { id: string }[]; banners: { id: string }[] }>(),
    );
  expect((await home()).collections.map((c) => c.id)).toContain(collection.id);
  expect(
    (await postAuth(path, { sections: { categories: true, collections: false }, expectedRevision: 1 }, owner.headers))
      .status,
  ).toBe(200);
  expect((await document("&home=1")).categories.length).toBeGreaterThan(0);
  expect(await home()).toMatchObject({ collections: [], banners: [{ id: expect.any(String) }] });
  expect((await getAuth(`/api/materials/collections/${collection.id}?shop=lavka`)).status).toBe(200);
  expect(await (await getAuth("/api/materials/collections?shop=lavka")).json()).toMatchObject({
    items: [{ id: collection.id }],
  });
  expect((await getAuth(`/api/catalog/page?scope=collection:${collection.id}&shop=lavka`)).status).toBe(200);
  expect(
    (await postAuth(path, { sections: { categories: true, collections: true }, expectedRevision: 2 }, owner.headers))
      .status,
  ).toBe(200);
  expect((await home()).collections).toHaveLength(1);
  await env.PLATFORM.prepare("UPDATE memberships SET revoked_at=? WHERE account_id=?")
    .bind(Date.now(), editor.accountId)
    .run();
  expect((await postAuth(path, input, headers)).status).toBe(403);
});
