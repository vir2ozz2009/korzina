import { readFile } from "node:fs/promises";
import { assert, target } from "./assets.mjs";

const catalog = "/api/seller/catalog";
const materials = "/api/seller/materials";

export async function applyCatalog(content, bundle, before, journal, api) {
  const command = (key, path, data, binary = false) => journal.command(key, path, data, api, binary);
  const ids = journal.data.ids;
  const remember = async (key, id) => {
    ids[key] = id;
    await journal.save();
    return id;
  };
  const media = async (path) => {
    if (journal.data.media[path]) return journal.data.media[path].id;
    const asset = bundle.assets.find((a) => a.source === path);
    assert(asset, `Unknown asset: ${path}`);
    const result = await command(
      `media:${asset.sha256}`,
      "/api/media/upload?as=seller&purpose=product",
      await readFile(asset.path),
      true,
    );
    assert(result.image?.src.includes(`/${target.id}/`), "Media escaped shop prefix");
    journal.data.media[path] = { id: result.id, sha256: asset.sha256, image: result.image };
    await journal.save();
    return result.id;
  };
  // Hide old banners first: publishing is limited to five active banners.
  for (const row of before.banners)
    if (row.published && !Object.values(ids).includes(row.id))
      await command(`hide:banner:${row.id}`, `${materials}/banners/${row.id}/hide`, { expectedVersion: row.version });
  for (const c of content.categories) {
    const key = `categories:${c.id}`;
    if (!ids[key]) {
      const r = await command(key, `${catalog}/groups/categories`, {
        name: c.title,
        visible: true,
        parentId: null,
        photo: { id: await media(c.asset) },
      });
      await remember(key, r.group.id);
    }
  }
  for (const p of content.products) {
    const key = `products:${p.id}`;
    if (!ids[key]) {
      const photos = [];
      for (const path of p.assets) photos.push({ id: await media(path) });
      const r = await command(key, `${catalog}/products`, {
        name: p.title,
        description: p.description,
        ingredients: "",
        storageNotes: "",
        categoryId: ids[`categories:${p.category}`],
        brandId: null,
        status: "selling",
        recommendations: "auto",
        recommendationIds: [],
        photos,
        variants: p.variants.map((v) => ({
          name: v.label,
          priceMinor: v.price,
          oldPriceMinor: null,
          visible: true,
          stock: v.stock,
        })),
      });
      await remember(key, r.product.id);
    }
  }
  for (const c of content.collections) {
    const key = `collections:${c.id}`;
    if (!ids[key]) {
      const r = await command(key, `${materials}/collections`, {
        title: c.title,
        products: c.products.map((p) => ids[`products:${p}`]),
        photoId: await media(c.asset),
        photoOrigin: "upload",
        publish: true,
      });
      await remember(key, r.id);
    }
  }
  for (const c of [
    {
      id: "main",
      hero: {
        title: content.mainCover.text.title,
        asset: content.mainCover.background,
        text: content.mainCover.text.subtitle,
      },
    },
    ...content.collections.filter((c) => c.hero),
  ]) {
    const key = `banners:${c.id}`;
    if (!ids[key]) {
      const r = await command(key, `${materials}/banners`, {
        title: c.hero.title,
        text: c.hero.text ?? "",
        photoId: await media(c.hero.asset),
        photoOrigin: "upload",
        bannerView: "full",
        publish: true,
        ...(c.id === "main" ? {} : { action: "collection", targetId: ids[`collections:${c.id}`] }),
      });
      await remember(key, r.id);
    }
  }
  const wanted = new Set(Object.values(ids));
  for (const row of before.products)
    if (!wanted.has(row.id) && row.status !== "hidden")
      await command(`hide:product:${row.id}`, `${catalog}/bulk`, {
        products: [{ id: row.id, revision: row.revision }],
        action: { kind: "hide" },
      });
  for (const row of before.collections)
    if (!wanted.has(row.id) && row.published)
      await command(`hide:collection:${row.id}`, `${materials}/collections/${row.id}/hide`, {
        expectedVersion: row.version,
      });
  for (const row of before.categories)
    if (!wanted.has(row.id) && row.visible && row.id !== "__uncategorized__")
      await command(`hide:category:${row.id}`, `${catalog}/groups/categories/${row.id}`, {
        expectedRevision: row.revision,
        name: row.name,
        visible: false,
        parentId: row.parentId,
        photo: row.photo ? { id: row.photo.id } : null,
      });
  return ids;
}
