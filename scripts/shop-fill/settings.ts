import type { Material, MaterialKind, MaterialPage } from "../../src/shared/contracts/materials.ts";
import type { PromoOffer } from "../../src/shared/contracts/promo.ts";
import type { PaymentOption } from "../../src/shared/contracts/seller-payments.ts";
import type { StoreProfile } from "../../src/shared/contracts/seller-shop-profile.ts";
import type { PhotoIds } from "./catalog.ts";
import type { BuilderClient } from "./client.ts";
import { type ShopFile, sameName } from "./spec.ts";

type Revision = { revision: number };

export async function fillProfile(client: BuilderClient, shop: ShopFile, logoId?: string) {
  const { revision, profile } = await client.get<Revision & { profile: StoreProfile }>("profile/data");
  const { logo, ...contacts } = shop.profile;
  const saved = profile.logo && { id: profile.logo.id, shape: profile.logo.shape };
  await client.save("PUT", "profile/data", {
    ...profile,
    ...contacts,
    expectedRevision: revision,
    name: shop.shop.name,
    logo: logo && logoId ? { id: logoId, shape: logo.shape } : saved,
  });
  if (!shop.theme) return;
  const theme = await client.get<Revision>("profile/theme");
  await client.save("PUT", "profile/theme", { expectedRevision: theme.revision, theme: shop.theme });
}

export async function fillReceiving(client: BuilderClient, shop: ShopFile) {
  const settings = await client.get<Revision>("receiving/settings");
  await client.save("PUT", "receiving/settings", { ...shop.receiving, expectedRevision: settings.revision });
  const hours = await client.get<Revision>("receiving/hours");
  await client.save("PUT", "receiving/hours", { ...shop.hours, expectedRevision: hours.revision });
  if (!shop.freeDeliveryFromMinor) return;
  const { offer } = await client.get<{ offer: PromoOffer | null }>("promotions/delivery-policy");
  if (offer?.status === "active" && offer.terms.minimumMinor === shop.freeDeliveryFromMinor) return;
  await client.save("POST", `promotions${offer ? `/${offer.id}` : ""}`, {
    action: "publish",
    revision: offer?.revision ?? 0,
    terms: {
      name: "Бесплатная доставка от суммы",
      kind: "automatic",
      delivery: true,
      discount: { type: "fixed", value: 0 },
      scope: { type: "all" },
      minimumMinor: shop.freeDeliveryFromMinor,
      confirmed: false,
    },
  });
}

export async function fillPayments(client: BuilderClient, shop: ShopFile) {
  const { revision, options } = await client.get<Revision & { options: PaymentOption[] }>("payments/settings");
  await client.save("PUT", "payments/settings", {
    expectedRevision: revision,
    options: shop.payments.map((payment) => {
      const prior = options.find(({ name }) => sameName(name) === sameName(payment.name));
      return {
        ...payment,
        id: payment.template === "cash" ? "cash" : prior && prior.id !== "cash" ? prior.id : crypto.randomUUID(),
        // Реквизиты и QR, которые продавец уже внёс, сохраняются.
        ...(prior?.details && { details: prior.details }),
        enabled: true,
      };
    }),
  });
}

async function readMaterials(client: BuilderClient, kind: MaterialKind) {
  const items: Material[] = [];
  let cursor: string | null = null;
  do {
    const query: string = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    const page: MaterialPage = await client.get<MaterialPage>(`materials/${kind}${query}`);
    items.push(...page.items);
    cursor = page.next;
  } while (cursor);
  return items;
}

async function fillMaterials(
  client: BuilderClient,
  kind: MaterialKind,
  drafts: (Pick<Material, "title" | "text"> & Partial<Material>)[],
) {
  const current = await readMaterials(client, kind);
  const ids = new Map<string, string>();
  // Новый материал встаёт первым, поэтому создаём с конца: на витрине порядок будет как в файле.
  for (const draft of drafts.toReversed()) {
    const prior = current.find(({ title }) => sameName(title) === sameName(draft.title));
    const { id } = await client.save<Material>("POST", `materials/${kind}${prior ? `/${prior.id}` : ""}`, {
      ...draft,
      ...(prior && { expectedVersion: prior.version }),
      // Черновик магазина покупателям не виден: публикуем сразу, чтобы запуск не требовал доработки.
      publish: true,
    });
    ids.set(sameName(draft.title), id);
  }
  return ids;
}

const picturedFirst = (shop: ShopFile, names: string[]) => {
  const pictured = new Set(shop.products.filter(({ photos }) => photos.length).map(({ name }) => sameName(name)));
  return names.toSorted((a, b) => Number(pictured.has(sameName(b))) - Number(pictured.has(sameName(a))));
};

export async function fillShowcase(
  client: BuilderClient,
  shop: ShopFile,
  products: Map<string, string>,
  photos: PhotoIds,
) {
  const upload = (path?: string) =>
    path ? { photoId: photos.get(path) ?? null, photoOrigin: "upload" as const } : { photoId: null };
  const collections = await fillMaterials(
    client,
    "collections",
    shop.collections.map(({ title, text, photo, products: names }) => ({
      title,
      text,
      ...upload(photo),
      products: picturedFirst(shop, names).map((name) => products.get(sameName(name)) ?? ""),
    })),
  );
  await fillMaterials(
    client,
    "banners",
    shop.banners.map(({ title, text, photo, product, collection }) => ({
      title,
      text,
      ...upload(photo),
      bannerView: "image" as const,
      // Текст слева: на узком экране срезается правый край фото, а не слова.
      crop: { x: 0, y: 0.5, scale: 1 },
      action: product ? ("product" as const) : collection ? ("collection" as const) : ("none" as const),
      targetId: (product ? products.get(sameName(product)) : collections.get(sameName(collection ?? ""))) ?? null,
    })),
  );
}

export async function verifyShowcase(client: BuilderClient, shop: ShopFile) {
  const problems: string[] = [];
  if (shop.freeDeliveryFromMinor) {
    const { offer } = await client.get<{ offer: PromoOffer | null }>("promotions/delivery-policy");
    if (offer?.status !== "active" || offer.terms.minimumMinor !== shop.freeDeliveryFromMinor)
      problems.push("Бесплатная доставка от суммы не включена");
  }
  for (const kind of ["collections", "banners"] as const) {
    const saved = new Map((await readMaterials(client, kind)).map((item) => [sameName(item.title), item]));
    for (const { title } of shop[kind])
      if (!saved.get(sameName(title))?.published) problems.push(`${title}: не опубликовано`);
  }
  return problems;
}
