import type { LaunchReadiness } from "../../src/shared/contracts/launch.ts";
import { fillCategories, fillProducts, orderProducts, type PhotoIds, verifyProducts } from "./catalog.ts";
import { type BuilderClient, type Photo, type ReadPhoto, RequestError } from "./client.ts";
import { fillPayments, fillProfile, fillReceiving, fillShowcase, verifyShowcase } from "./settings.ts";
import { type ShopFile, shopFiles, withGeneratedPhoto, withoutPhoto } from "./spec.ts";

type Draft = {
  name: string;
  slug: string;
  country: string | null;
  currency: string | null;
  storefrontUrl: string;
  readiness: LaunchReadiness;
  hasOwner: boolean;
};

async function openDraft(client: BuilderClient, { name, slug, country, currency }: ShopFile["shop"]) {
  const draft = await client.draft<Draft>(slug).catch(async (error: unknown) => {
    if (!(error instanceof RequestError) || error.code !== "SHOP_NOT_FOUND") throw error;
    await client.create({ name, slug, country });
    return client.draft<Draft>(slug);
  });
  // Чужой черновик с тем же адресом не трогаем: совпасть должны название, страна и валюта.
  if (draft.name !== name || draft.country !== country || draft.currency !== currency)
    throw new Error(
      `Адрес ${slug} занят другим черновиком: «${draft.name}», ${draft.country}, ${draft.currency}. Возьмите следующий вариант адреса.`,
    );
}

/** Обложка — готовая сцена. С ровным фоном сверху витрина приняла бы её за фото предмета и ужала вниз. */
const fullBleed = ({ bytes, metadata }: Photo): Photo => ({
  bytes,
  metadata: metadata?.materialProfile
    ? { ...metadata, materialProfile: { ...metadata.materialProfile, deviation: 255 } }
    : metadata,
});

/** Создаёт черновик, наполняет его и сверяет с сервера. Повторный запуск дописывает только недостающее. */
export async function fillShop(
  client: BuilderClient,
  shop: ShopFile,
  read: ReadPhoto,
  log: (line: string) => void = () => {},
  launch = false,
) {
  await openDraft(client, shop.shop);
  await client.open(shop.shop.slug);
  log("Черновик открыт");

  const logo = shop.profile.logo?.file;
  const photos: PhotoIds = new Map();
  const productFiles = new Set(shopFiles({ ...shop, profile: {} }));
  const covers = new Set(shop.collections.map(({ photo }) => photo));
  for (const path of productFiles) {
    const photo = await read(path);
    photos.set(path, await client.upload("product", covers.has(path) ? fullBleed(photo) : photo));
  }
  await fillProfile(client, shop, logo ? await client.upload("logo", await read(logo)) : undefined);
  log(`Фото загружены: ${photos.size}`);

  const categories = await fillCategories(client, shop, photos);
  const { ids, written } = await fillProducts(client, shop, categories, photos);
  log(`Товары: ${shop.products.length}, записано ${written}`);
  await orderProducts(client, shop);
  await fillReceiving(client, shop);
  await fillPayments(client, shop);
  await fillShowcase(client, shop, ids, photos);

  const { problems, extra } = await verifyProducts(client, shop, categories, photos);
  problems.push(...(await verifyShowcase(client, shop)));
  const { storefrontUrl, readiness, hasOwner } = await client.draft<Draft>(shop.shop.slug);
  for (const { key, ready } of readiness.items) if (!ready) problems.push(`Не готово к запуску: ${key}`);
  if (launch && !problems.length) {
    await client.launch(shop.shop.slug, readiness.revision);
    log("Магазин открыт");
  }
  return {
    ok: !problems.length,
    opened: launch && !problems.length,
    // Уведомления о заказах уходят владельцу: без него о заказе никто не узнает.
    hasOwner,
    storefront: storefrontUrl,
    products: shop.products.length,
    variants: shop.products.reduce((total, { variants }) => total + variants.length, 0),
    photos: photos.size,
    written,
    withoutPhoto: withoutPhoto(shop),
    generatedPhoto: withGeneratedPhoto(shop),
    extra,
    problems,
  };
}
