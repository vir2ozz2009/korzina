import type { SellerGroup, SellerProduct, SellerProductInput } from "../../src/shared/contracts/seller-catalog.ts";
import type { BuilderClient } from "./client.ts";
import { type ShopFile, sameName } from "./spec.ts";

export type PhotoIds = Map<string, string>;
type Page = { items: { id: string; name: string }[]; revision: number; nextCursor: string | null };
const photoId = (photos: PhotoIds, path: string) => {
  const id = photos.get(path);
  if (!id) throw new Error(`Фото не загружено: ${path}`);
  return id;
};

async function readProducts(client: BuilderClient) {
  const found = new Map<string, string>();
  let cursor: string | null = null;
  do {
    const query: string = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    const page: Page = await client.get<Page>(`catalog/products${query}`);
    for (const { id, name } of page.items) {
      if (found.has(sameName(name))) throw new Error(`В магазине два товара «${name}» — оставьте один`);
      found.set(sameName(name), id);
    }
    cursor = page.nextCursor;
  } while (cursor);
  return found;
}

export async function fillCategories(client: BuilderClient, shop: ShopFile, photos: PhotoIds) {
  const { groups } = await client.get<{ groups: SellerGroup[] }>("catalog/groups/categories");
  const ids = new Map(groups.map(({ id, name }) => [sameName(name), id]));
  for (const { name, photo } of shop.categories) {
    const prior = groups.find((group) => sameName(group.name) === sameName(name));
    const image = photo ? photoId(photos, photo) : (prior?.photo?.id ?? null);
    if (prior && prior.name === name && (prior.photo?.id ?? null) === image) continue;
    const { group } = await client.save<{ group: SellerGroup }>(
      "POST",
      `catalog/groups/categories${prior ? `/${prior.id}` : ""}`,
      {
        ...(prior && { expectedRevision: prior.revision }),
        name,
        visible: prior?.visible ?? true,
        parentId: prior?.parentId ?? null,
        photo: image ? { id: image } : null,
      },
    );
    ids.set(sameName(name), group.id);
  }
  return ids;
}

type Item = ShopFile["products"][number];
/** Сравнимая часть товара: одинаковая у файла и у ответа сервера, если товар сохранён верно. */
const fromFile = (item: Item, categories: Map<string, string>, photos: PhotoIds) => ({
  name: item.name,
  description: item.description,
  ingredients: item.ingredients,
  storageNotes: item.storageNotes,
  categoryId: categories.get(sameName(item.category)) ?? null,
  madeToOrder: item.madeToOrder,
  hidden: item.hidden,
  photos: item.photos.map((path) => photoId(photos, path)),
  variants: item.variants.map(({ name, priceMinor, oldPriceMinor, guideMinor }) => ({
    name,
    priceMinor,
    oldPriceMinor,
    guideMinor,
  })),
});
const fromServer = (product: SellerProduct): ReturnType<typeof fromFile> => ({
  name: product.name,
  description: product.description,
  ingredients: product.ingredients,
  storageNotes: product.storageNotes,
  categoryId: product.categoryId,
  madeToOrder: product.madeToOrder ?? false,
  hidden: product.status === "hidden",
  photos: product.photos.map(({ id }) => id),
  variants: product.variants.map(({ name, priceMinor, oldPriceMinor, guideMinor }) => ({
    name,
    priceMinor,
    oldPriceMinor,
    guideMinor: guideMinor ?? null,
  })),
});
const difference = (expected: ReturnType<typeof fromFile>, actual: ReturnType<typeof fromFile>) =>
  Object.keys(expected).filter((key) => {
    const field = key as keyof typeof expected;
    return JSON.stringify(expected[field]) !== JSON.stringify(actual[field]);
  });

export async function fillProducts(
  client: BuilderClient,
  shop: ShopFile,
  categories: Map<string, string>,
  photos: PhotoIds,
) {
  const ids = await readProducts(client);
  let written = 0;
  // Новый товар встаёт первым, поэтому создаём с конца: на витрине порядок будет как в файле.
  for (const item of shop.products.toReversed()) {
    const id = ids.get(sameName(item.name));
    const prior = id ? await client.get<SellerProduct>(`catalog/products/${id}`) : undefined;
    const { hidden, variants, photos: images, ...wanted } = fromFile(item, categories, photos);
    if (prior && !difference({ hidden, variants, photos: images, ...wanted }, fromServer(prior)).length) continue;
    const input: SellerProductInput = {
      ...wanted,
      ...(prior && { expectedRevision: prior.revision }),
      status: hidden ? "hidden" : "selling",
      brandId: prior?.brandId ?? null,
      recommendations: prior?.recommendations ?? "auto",
      recommendationIds: prior?.recommendationIds ?? [],
      photos: images.map((image) => ({ id: image })),
      variants: variants.map((variant) => {
        const saved = prior?.variants.find(({ name }) => sameName(name) === sameName(variant.name));
        return { ...variant, ...(saved && { id: saved.id }), visible: true, stock: saved?.stock ?? null };
      }),
    };
    const { product } = await client.save<{ product: SellerProduct }>(
      "POST",
      `catalog/products${id ? `/${id}` : ""}`,
      input,
    );
    ids.set(sameName(item.name), product.id);
    written++;
  }
  return { ids, written };
}

/** Товары с фото — первыми, порядок внутри групп прежний. Сервер переставляет до 32 товаров за раз. */
export async function orderProducts(client: BuilderClient, shop: ShopFile) {
  const pictured = new Set(shop.products.filter(({ photos }) => photos.length).map(({ name }) => sameName(name)));
  const ids = [...(await readProducts(client))].filter(([name]) => pictured.has(name)).map(([, id]) => id);
  for (let end = ids.length; end > 0; end -= 32) {
    const { revision } = await client.get<Page>("catalog/products");
    await client.save("POST", "catalog/product-order", {
      expectedRevision: revision,
      action: { kind: "first", ids: ids.slice(Math.max(0, end - 32), end) },
    });
  }
}

/** Перечитывает каждый товар с сервера: успех команды сам по себе не считается доказательством. */
export async function verifyProducts(
  client: BuilderClient,
  shop: ShopFile,
  categories: Map<string, string>,
  photos: PhotoIds,
) {
  const ids = await readProducts(client);
  const problems: string[] = [];
  for (const item of shop.products) {
    const id = ids.get(sameName(item.name));
    if (!id) {
      problems.push(`${item.name}: нет на сервере`);
      continue;
    }
    const actual = fromServer(await client.get<SellerProduct>(`catalog/products/${id}`));
    const fields = difference(fromFile(item, categories, photos), actual);
    if (fields.length) problems.push(`${item.name}: отличается ${fields.join(", ")}`);
  }
  const pictured = new Map(shop.products.map(({ name, photos }) => [sameName(name), photos.length > 0]));
  const order = [...ids.keys()].flatMap((name) => pictured.get(name) ?? []);
  if (order.lastIndexOf(true) > order.indexOf(false) && order.includes(false))
    problems.push("Товары без фото стоят раньше товаров с фото");
  const listed = new Set(shop.products.map(({ name }) => sameName(name)));
  return { problems, extra: [...ids.keys()].filter((name) => !listed.has(name)) };
}
