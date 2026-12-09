import { assert, target } from "./assets.mjs";

const catalog = "/api/seller/catalog";
const materials = "/api/seller/materials";

export async function inventory(api) {
  const access = await api(`${catalog}/access`);
  assert(
    access.shop.id === target.id && access.shop.slug === target.shop && access.canWrite && access.currency === "VND",
    "Wrong shop/access/currency",
  );
  const products = [],
    collections = [],
    banners = [];
  for (const [path, rows, cursorName] of [
    [`${catalog}/products`, products, "nextCursor"],
    [`${materials}/collections`, collections, "next"],
    [`${materials}/banners`, banners, "next"],
  ]) {
    let cursor;
    do {
      const page = await api(path + (cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""));
      rows.push(...page.items);
      cursor = page[cursorName];
    } while (cursor);
  }
  return { products, collections, banners, categories: (await api(`${catalog}/groups/categories`)).groups };
}

export function plan(content, before, journal) {
  const commands = [];
  for (const kind of ["categories", "products", "collections", "banners"]) {
    const source =
      kind === "banners"
        ? [
            { id: "main", title: content.mainCover.text.title },
            ...content.collections.filter((c) => c.hero).map((c) => ({ id: c.id, title: c.hero.title })),
          ]
        : content[kind];
    const wanted = new Set();
    for (const item of source) {
      const id = journal.data.ids[`${kind}:${item.id}`];
      if (id) wanted.add(id);
      commands.push({ kind, key: item.id, title: item.title, action: id ? "keep" : "create", id: id ?? null });
    }
    for (const row of before[kind]) {
      const visible =
        kind === "products"
          ? row.status !== "hidden"
          : kind === "categories"
            ? row.visible && row.id !== "__uncategorized__"
            : row.published;
      if (!wanted.has(row.id) && visible) commands.push({ kind, action: "hide", id: row.id });
    }
  }
  return commands;
}

export async function checkCatalog(content, journal, api, discounted = false) {
  const after = await inventory(api);
  assert(after.products.filter((p) => p.status !== "hidden").length === 26, "Expected 26 visible products");
  assert(after.categories.filter((c) => c.onStorefront).length === 7, "Expected 7 nonempty categories");
  assert(after.collections.filter((c) => c.published).length === 6, "Expected 6 published collections");
  for (const p of content.products) {
    const actual = await api(`${catalog}/products/${journal.data.ids[`products:${p.id}`]}`);
    assert(
      actual.name === p.title &&
        actual.status === "selling" &&
        actual.categoryId === journal.data.ids[`categories:${p.category}`],
      `Product mismatch: ${p.id}`,
    );
    assert(
      JSON.stringify(actual.photos.map((p) => p.id)) === JSON.stringify(p.assets.map((a) => journal.data.media[a].id)),
      `Gallery order: ${p.id}`,
    );
    const sale = discounted && ["tomato", "milk", "blueberry"].includes(p.id);
    assert(
      actual.variants.length === p.variants.length &&
        actual.variants.every(
          (v, i) => v.priceMinor === Math.round(p.variants[i].price * (sale ? 0.9 : 1)) && v.stock > 0,
        ),
      `Variant price/stock: ${p.id}`,
    );
  }
  for (const c of content.collections) {
    const publicView = await api(`/api/materials/collections/${journal.data.ids[`collections:${c.id}`]}`);
    assert(publicView.productCount === c.products.length, `Public collection count: ${c.id}`);
    const actual = await api(`${materials}/collections/${journal.data.ids[`collections:${c.id}`]}`);
    assert(
      JSON.stringify(actual.products) === JSON.stringify(c.products.map((p) => journal.data.ids[`products:${p}`])),
      `Collection links: ${c.id}`,
    );
  }
  return { products: 26, categories: 7, collections: 6, galleries: 4 };
}
