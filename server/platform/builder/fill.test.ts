import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { builderClient, type Photo } from "../../../scripts/shop-fill/client";
import { fillShop } from "../../../scripts/shop-fill/fill";
import { shopFile, withGeneratedPhoto, withoutPhoto } from "../../../scripts/shop-fill/spec";
import type { MaterialPage } from "../../../src/shared/contracts/materials";
import { digest } from "../../auth/tokens";
import { app } from "../../index";
import { setupPlatform } from "../../testing/platform";
import { botFixtureKey } from "../../testing/shop-bot";
import { builderKeySetting } from "./session";

const key = "c".repeat(64);
const bindings = { ...env, ENCRYPTION_KEY: botFixtureKey };
// Свой адрес у каждого клиента: сквозные проверки не упираются в общий лимит запросов.
let address = 0;
const uploads: (number | undefined)[] = [];
const client = (builderKey = key) => {
  const ip = `192.0.2.${++address}`;
  const send = async (request: Request) => {
    request.headers.set("CF-Connecting-IP", ip);
    const metadata = request.headers.get("X-Photo-Metadata");
    if (metadata) uploads.push((JSON.parse(metadata) as Photo["metadata"])?.materialProfile?.deviation);
    return app.fetch(request, bindings);
  };
  return builderClient({ origin: "https://demo.korzina.app", key: builderKey, send, wait: async () => {} });
};
const pixel = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAL0lEQVR4nO3OMQEAAAjDsIF/z0MGT2qgmbbNY/s5BwAAAAAAAAAAAAAAAAAASJIDTYgEPEq9nRUAAAAASUVORK5CYII=",
  ),
  (character) => character.charCodeAt(0),
);
const day = [{ start: "10:00", end: "21:00" }];
const input = {
  shop: { name: "Тестовая кухня", slug: "test-kitchen", country: "VN", currency: "VND" },
  profile: { logo: { file: "logo.png", shape: "circle" }, telegram: "@test_kitchen" },
  categories: [
    { name: "Творог", photo: "category-1.png" },
    { name: "Сырники", photo: "category-2.png" },
  ],
  products: [
    { name: "Соус", category: "Творог", source: "пост 3", variants: [{ name: "200 г", priceMinor: 90_000 }] },
    {
      name: "Творог 4%",
      category: "Творог",
      source: "пост 1",
      photos: ["a.png"],
      variants: [
        { name: "250 г", priceMinor: 110_000 },
        { name: "500 г", priceMinor: 200_000 },
      ],
    },
    { name: "Сырники", category: "Сырники", source: "пост 2", variants: [{ name: "6 шт", priceMinor: 160_000 }] },
  ],
  receiving: { delivery: { mode: "text", payee: "shop", tariff: { kind: "after_order" } }, minimumMinor: 80_000 },
  freeDeliveryFromMinor: 500_000,
  hours: {
    delivery: {
      days: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day },
      interval: "after_order",
      preparation: "hour",
    },
    closedDates: [],
  },
  payments: [
    { template: "cash", name: "Наличные" },
    { template: "custom", name: "QR-перевод", instruction: "Продавец пришлёт QR после заказа", requiresReceipt: true },
  ],
  collections: ["Хиты", "К завтраку", "К чаю", "Новинки"].map((title, index) => ({
    title,
    photo: `cover-${index}.png`,
    products: ["Сырники", "Соус", "Творог 4%"],
  })),
  banners: [{ title: "Домашние завтраки", photo: "a.png", collection: "Хиты" }],
};
const materialProfile = {
  width: 32,
  height: 32,
  top: Array.from({ length: 8 }, () => "#ffffff"),
  edges: Array.from({ length: 8 }, () => "#ffffff"),
  cells: Array.from({ length: 256 }, () => [255, 255, 255] as [number, number, number]),
  deviation: 0,
};
const read = async (): Promise<Photo> => ({
  bytes: pixel,
  metadata: { width: 32, height: 32, edgeColor: "#ffffff", materialProfile },
});

beforeAll(async () => {
  await setupPlatform();
  await env.PLATFORM.prepare("INSERT INTO platform_settings(key,value) VALUES (?,?)")
    .bind(builderKeySetting, await digest(key))
    .run();
});

it("одна команда создаёт черновик, наполняет его и подтверждает готовность; повтор ничего не дублирует", async () => {
  const shop = shopFile.parse(input);
  const first = await fillShop(client(), shop, read);
  expect(first).toMatchObject({
    ok: true,
    products: 3,
    variants: 4,
    written: 3,
    withoutPhoto: ["Соус", "Сырники"],
    extra: [],
  });
  const row = await env.PLATFORM.prepare("SELECT status,currency FROM shops WHERE slug='test-kitchen'").first();
  expect(row).toEqual({ status: "draft", currency: "VND" });

  const seller = client();
  await seller.open("test-kitchen");
  const products = await seller.get<{ items: { name: string }[]; total: number }>("catalog/products");
  expect(products.items.map(({ name }) => name)).toEqual(["Творог 4%", "Соус", "Сырники"]);
  const [banner] = (await seller.get<MaterialPage>("materials/banners")).items;
  expect(banner).toMatchObject({ bannerView: "image", crop: { x: 0, y: 0.5, scale: 1 } });
  const collections = await seller.get<MaterialPage>("materials/collections");
  expect(collections.items.map(({ title }) => title)).toEqual(["Хиты", "К завтраку", "К чаю", "Новинки"]);

  // Обложка с ровным фоном показывается на всю плитку, а не ужимается вниз; остальные фото — как разобраны.
  expect(uploads.filter((deviation) => deviation === 255)).toHaveLength(4);
  expect(uploads.filter((deviation) => deviation === 0)).toHaveLength(4);

  expect(await fillShop(client(), shop, read)).toMatchObject({ ok: true, written: 0, extra: [] });
  const dearer = structuredClone(input);
  dearer.products[1].variants[0].priceMinor = 120_000;
  expect(await fillShop(client(), shopFile.parse(dearer), read)).toMatchObject({ ok: true, written: 1, extra: [] });
  expect((await seller.get<MaterialPage>("materials/banners")).items).toHaveLength(1);
});

it("не создаёт магазин без ключа и не трогает чужой черновик или открытый магазин", async () => {
  const other = shopFile.parse({ ...input, shop: { ...input.shop, slug: "test-other" } });
  await expect(fillShop(client("d".repeat(64)), other, read)).rejects.toMatchObject({ status: 401 });
  expect(await env.PLATFORM.prepare("SELECT 1 FROM shops WHERE slug='test-other'").first()).toBeNull();
  const renamed = shopFile.parse({ ...input, shop: { ...input.shop, name: "Другая кухня" } });
  await expect(fillShop(client(), renamed, read)).rejects.toThrow("занят другим черновиком");
  const open = shopFile.parse({ ...input, shop: { ...input.shop, slug: "lavka" } });
  await expect(fillShop(client(), open, read)).rejects.toMatchObject({ status: 403 });
});

it("проверка файла ловит масштаб цены, реквизиты и чужие ссылки до записи", () => {
  const broken = structuredClone(input);
  broken.products[1].variants[0].priceMinor = 110;
  broken.payments[1].instruction = "Перевод на 9704 1234 5678 9012";
  broken.collections[0].products = ["Нет такого", "Сырники", "Соус"];
  const messages = shopFile.safeParse(broken).error?.issues.map(({ message }) => message);
  expect(messages).toEqual([
    "Цена VND — в целых донгах: 50 000 ₫ → 50000",
    "Нет товара «Нет такого»",
    "Похоже на реквизиты: их вносит продавец",
  ]);
});

it("с флагом открытия открывает готовый магазин; ключ действует в нём до появления владельца", async () => {
  const shop = shopFile.parse({ ...input, shop: { ...input.shop, slug: "test-open" } });
  expect(await fillShop(client(), shop, read)).toMatchObject({ ok: true, opened: false });
  expect(await fillShop(client(), shop, read, undefined, true)).toMatchObject({
    ok: true,
    opened: true,
    hasOwner: false,
  });
  expect(await env.PLATFORM.prepare("SELECT status FROM shops WHERE slug='test-open'").first("status")).toBe("active");
  const seller = client();
  await seller.open("test-open");
  expect(await fillShop(client(), shop, read, undefined, true)).toMatchObject({ ok: true, opened: true, written: 0 });
  await env.PLATFORM.batch([
    env.PLATFORM.prepare("INSERT INTO accounts(id) VALUES('test-open-owner')"),
    env.PLATFORM.prepare(
      "INSERT INTO memberships(shop_id,account_id,role) SELECT id,'test-open-owner','owner' FROM shops WHERE slug='test-open'",
    ),
  ]);
  await expect(seller.get("catalog/products")).rejects.toMatchObject({ status: 403 });
  await expect(fillShop(client(), shop, read)).rejects.toMatchObject({ status: 403 });
  // Уход владельца доступ не возвращает.
  await env.PLATFORM.prepare("UPDATE memberships SET revoked_at=1 WHERE account_id='test-open-owner'").run();
  await expect(fillShop(client(), shop, read)).rejects.toMatchObject({ status: 403 });
});

it("не открывает неготовый, чужой черновик и магазин по устаревшей сверке", async () => {
  await client().create({ name: "Пустая", slug: "test-empty", country: "VN" });
  const revision = "0".repeat(64);
  await expect(client().launch("test-empty", revision)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await client().open("test-empty");
  await expect(client().launch("test-empty", revision)).rejects.toMatchObject({ code: "NOT_READY" });
  await expect(client("d".repeat(64)).launch("test-kitchen", revision)).rejects.toMatchObject({ status: 401 });
  await expect(client().launch("test-kitchen", revision)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(
    await env.PLATFORM.prepare(
      "SELECT count(*) FROM shops WHERE slug IN ('test-empty','test-kitchen') AND status='draft'",
    ).first("count(*)"),
  ).toBe(2);
});

it("требует картинку видимой категории и отличает картинки GPT от фото продавца", () => {
  const categories = input.categories.map(({ name }) => ({ name }));
  expect(shopFile.safeParse({ ...input, categories }).error?.issues[0].message).toBe("Нужна картинка категории");
  const hidden = input.products.map((item) => ({ ...item, hidden: true }));
  expect(shopFile.safeParse({ ...input, categories, products: hidden }).success).toBe(true);
  const drawn = input.products.map((item) => ({ ...item, photos: item.photos ?? ["design/products/1.png"] }));
  const shop = shopFile.parse({ ...input, products: drawn });
  expect([withoutPhoto(shop), withGeneratedPhoto(shop)]).toEqual([[], ["Соус", "Сырники"]]);
});

it("меньше четырёх подборок не принимает", () => {
  const few = { ...input, collections: input.collections.slice(0, 3) };
  expect(shopFile.safeParse(few).error?.issues[0].message).toBe("Подборок меньше четырёх — не заводите ни одной");
  expect(shopFile.safeParse({ ...input, collections: [], banners: [] }).success).toBe(true);
  const borrowed = { ...input, collections: input.collections.map((item) => ({ ...item, photo: "a.png" })) };
  expect(shopFile.safeParse(borrowed).error?.issues[0].message).toBe("Обложка — своя картинка, не фото товара");
});
