import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import type { previewMaterial } from "../materials/preview";

type Preview = ReturnType<typeof previewMaterial>;

import type { CatalogImage } from "../../../src/shared/contracts/catalog";
import type { Material } from "../../../src/shared/contracts/materials";
import { materialDraft } from "../../../src/shared/contracts/materials";
import type { SellerGroup, SellerProduct } from "../../../src/shared/contracts/seller-catalog";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { setupCheckout } from "../checkout/testing";

beforeAll(async () => {
  await setupPlatform();
  await setupCheckout();
});

it("BUG-004: private catalog and material photos use the selected shop media, public documents stay relative", async () => {
  const { headers } = await sellerFixture("korzina-demo-lavka");
  const id = crypto.randomUUID();
  await catalogSql(
    `INSERT INTO media(id,owner,purpose,status,ready,bytes,mime,request_key,fingerprint,created_at,crop_position,width,height)
     VALUES(?,'test','product','attached',1,30,'image/webp',?,'local',?,'{"x":0.2,"y":0.7}',1200,900)`,
    id,
    id,
    Date.now(),
  );
  await catalogSql("UPDATE product_photos SET media_id=? WHERE product_id='product-01'", id);
  await catalogSql("UPDATE categories SET photo_id=? WHERE id='home'", id);
  const image = (value: CatalogImage | null | undefined) => {
    expect(value).toMatchObject({
      src: `${env.MEDIA_PUBLIC_URL}/korzina-demo-lavka/${id}/original-800.webp`,
      original: { src: `${env.MEDIA_PUBLIC_URL}/korzina-demo-lavka/${id}/original.webp` },
      cropPosition: { x: 0.2, y: 0.7 },
      width: 1200,
      height: 900,
    });
    expect(value?.srcSet.split(", ")).toEqual(
      [160, 400, 800, 1600].map((w) => `${env.MEDIA_PUBLIC_URL}/korzina-demo-lavka/${id}/original-${w}.webp ${w}w`),
    );
  };
  type Items = { items: { id: string; image: CatalogImage | null }[] };
  const read = async <T>(path: string) => {
    const res = await getAuth(`/api/seller/${path}${path.includes("?") ? "&" : "?"}store=lavka`, headers);
    expect(res.status).toBe(200);
    return res.json<T>();
  };
  image((await read<Items>("catalog/products")).items.find((p) => p.id === "product-01")?.image);
  image((await read<SellerProduct>("catalog/products/product-01")).photos[0].image);
  image(
    (await read<{ groups: SellerGroup[] }>("catalog/groups/categories")).groups.find((g) => g.id === "home")?.image,
  );
  image((await read<SellerGroup>("catalog/groups/categories/home")).photo?.image);
  image((await read<{ image: CatalogImage | null }[]>("materials/products?ids=product-01"))[0].image);
  const draft = materialDraft.parse({ title: "Photo regression", products: ["product-01"] });
  const save = await postAuth("/api/seller/materials/collections?store=lavka", { ...draft, publish: true }, headers);
  expect(save.status).toBe(200);
  const saved = await save.json<Material>();
  image(saved.photo);
  image((await read<Material>(`materials/collections/${saved.id}`)).photo);
  image((await read<{ items: Material[] }>("materials/collections")).items[0].photo);
  image((await read<{ collections: Material[] }>("materials/home")).collections[0].photo);
  const preview = await postAuth("/api/seller/materials/collections/preview?store=lavka", { draft }, headers);
  expect(preview.status).toBe(200);
  const data = await preview.json<Preview>();
  image(data.material.photo);
  image(data.products.items[0].image);
  image(data.catalog.items.find((p) => p.id === "product-01")?.image);
  const page = await postAuth(
    "/api/seller/materials/collections/preview-page?store=lavka",
    { draft, input: { scope: "collection:preview" } },
    headers,
  );
  expect(page.status).toBe(200);
  image((await page.json<Items>()).items[0].image);
  const publicDocument = await getAuth("/api/catalog/document?shop=lavka");
  expect((await publicDocument.json<Items>()).items.find((p) => p.id === "product-01")?.image?.src).toBe(
    `/korzina-demo-lavka/${id}/original-800.webp`,
  );
  expect((await getAuth("/api/seller/catalog/products?store=test2", headers)).status).toBe(403);
});
