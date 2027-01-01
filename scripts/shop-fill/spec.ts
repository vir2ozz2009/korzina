import { z } from "zod";
import { saveReceivingHours, saveReceivingSettings } from "../../src/shared/contracts/seller-receiving.ts";

// Файл shop.json сборщика (docs/shop-spec-prompt.md). Связи — по названиям, фото — путями от папки магазина.
const minor = z.number().int().nonnegative();
const file = z.string().min(1);
const unique = <T>(items: T[], name: (item: T) => string) =>
  new Set(items.map((item) => sameName(name(item)))).size === items.length;
export const sameName = (value: string) => value.normalize("NFKC").toLocaleLowerCase("ru").replace(/\s+/gu, " ").trim();

const variant = z.strictObject({
  name: z.string().trim().max(120),
  priceMinor: minor,
  oldPriceMinor: minor.nullable().default(null),
  guideMinor: minor.positive().nullable().default(null),
});
const product = z.strictObject({
  name: z.string().trim().min(1).max(150),
  category: z.string().trim().min(1),
  description: z.string().max(2500).default(""),
  ingredients: z.string().max(1200).default(""),
  storageNotes: z.string().max(1200).default(""),
  madeToOrder: z.boolean().default(false),
  hidden: z.boolean().default(false),
  photos: z.array(file).max(12).default([]),
  source: z.string().min(1).describe("Ссылка на пост или строка прайса, откуда взяты цена и состав"),
  variants: z
    .array(variant)
    .min(1)
    .max(20)
    .refine((variants) => unique(variants, ({ name }) => name), "Названия фасовок повторяются")
    .refine((variants) => variants.length === 1 || variants.every(({ name }) => name), "Назовите каждую фасовку"),
});
const payment = z.strictObject({
  template: z.enum(["cash", "card", "sbp", "crypto", "custom"]),
  name: z.string().trim().min(1).max(80),
  instruction: z.string().trim().max(2000).optional(),
  requiresReceipt: z.boolean().default(false),
});
const title = z.string().trim().min(1).max(30);
const text = z.string().trim().max(60).default("");

export const shopFile = z
  .strictObject({
    shop: z.strictObject({
      name: z.string().trim().min(1).max(100),
      slug: z.string(),
      country: z.string().length(2),
      currency: z.string().regex(/^[A-Z]{3}$/),
    }),
    profile: z
      .strictObject({
        logo: z.strictObject({ file, shape: z.enum(["circle", "square", "wide"]) }).optional(),
        telegram: z.string().optional(),
        phone: z.string().optional(),
        email: z.string().optional(),
        address: z.string().max(300).optional(),
        timeZone: z.string().optional(),
      })
      .default({}),
    categories: z
      .array(z.strictObject({ name: z.string().trim().min(1).max(120), photo: file.optional() }))
      .min(1)
      .refine((items) => unique(items, ({ name }) => name), "Категории повторяются"),
    products: z
      .array(product)
      .min(1)
      .refine((items) => unique(items, ({ name }) => name), "Товары повторяются"),
    receiving: saveReceivingSettings.omit({ expectedRevision: true }),
    freeDeliveryFromMinor: minor
      .positive()
      .optional()
      .describe("Бесплатная доставка от суммы, если её обещает продавец"),
    hours: saveReceivingHours.omit({ expectedRevision: true }),
    payments: z
      .array(payment)
      .min(1)
      .max(20)
      .refine((items) => unique(items, ({ name }) => name), "Способы оплаты повторяются"),
    collections: z
      .array(z.strictObject({ title, text, photo: file, products: z.array(z.string()).min(3) }))
      .refine((items) => unique(items, (item) => item.title), "Подборки повторяются")
      .refine((items) => !items.length || items.length >= 4, "Подборок меньше четырёх — не заводите ни одной")
      .default([]),
    banners: z
      .array(
        z.strictObject({
          title,
          text,
          photo: file,
          product: z.string().optional(),
          collection: z.string().optional(),
        }),
      )
      .max(5)
      .refine((items) => unique(items, (item) => item.title), "Баннеры повторяются")
      .default([]),
  })
  .superRefine((shop, context) => {
    const issue = (message: string, ...path: (string | number)[]) =>
      context.addIssue({ code: "custom", message, path });
    const categories = new Set(shop.categories.map(({ name }) => sameName(name)));
    const products = new Set(shop.products.map(({ name }) => sameName(name)));
    const collections = new Set(shop.collections.map((item) => sameName(item.title)));
    shop.products.forEach((item, index) => {
      if (!categories.has(sameName(item.category))) issue("Нет такой категории", "products", index, "category");
      item.variants.forEach((option, position) => {
        const path = ["products", index, "variants", position, "priceMinor"] as const;
        if (!item.madeToOrder && !item.hidden && !option.priceMinor) issue("Нет цены", ...path);
        if (shop.shop.currency === "VND" && option.priceMinor > 0 && option.priceMinor < 1000)
          issue("Цена VND — в целых донгах: 50 000 ₫ → 50000", ...path);
        if (option.oldPriceMinor !== null && option.oldPriceMinor <= option.priceMinor)
          issue("Старая цена должна быть выше новой", ...path.slice(0, 4), "oldPriceMinor");
      });
    });
    if (shop.freeDeliveryFromMinor && !shop.receiving.delivery)
      issue("Доставка выключена — порог не нужен", "freeDeliveryFromMinor");
    shop.categories.forEach((item, index) => {
      const shown = shop.products.some((entry) => !entry.hidden && sameName(entry.category) === sameName(item.name));
      if (shown && !item.photo) issue("Нужна картинка категории", "categories", index, "photo");
    });
    const productPhotos = new Set(shop.products.flatMap(({ photos }) => photos));
    const covers = new Set<string>();
    shop.collections.forEach((item, index) => {
      if (productPhotos.has(item.photo))
        issue("Обложка — своя картинка, не фото товара", "collections", index, "photo");
      if (covers.has(item.photo)) issue("Обложки подборок повторяются", "collections", index, "photo");
      covers.add(item.photo);
      for (const name of item.products)
        if (!products.has(sameName(name))) issue(`Нет товара «${name}»`, "collections", index, "products");
    });
    shop.banners.forEach((item, index) => {
      if (item.product && item.collection) issue("Выберите товар или подборку", "banners", index);
      if (item.product && !products.has(sameName(item.product))) issue("Нет такого товара", "banners", index);
      if (item.collection && !collections.has(sameName(item.collection))) issue("Нет такой подборки", "banners", index);
    });
    shop.payments.forEach((item, index) => {
      if (item.template !== "cash" && !item.instruction) issue("Нужна инструкция для покупателя", "payments", index);
      if (item.template === "cash" && item.requiresReceipt) issue("Наличным квитанция не нужна", "payments", index);
      if (/\d(?:[ -]?\d){9,}/u.test(item.instruction ?? ""))
        issue("Похоже на реквизиты: их вносит продавец", "payments", index, "instruction");
    });
  });
export type ShopFile = z.infer<typeof shopFile>;

/** Видимые товары без фото: им нужна картинка от GPT. */
export const withoutPhoto = (shop: ShopFile) =>
  shop.products.filter((item) => !item.hidden && !item.photos.length).map(({ name }) => name);
/** Картинки товаров от GPT лежат в design/products/, чтобы продавец знал, какие заменить своими. */
export const withGeneratedPhoto = (shop: ShopFile) =>
  shop.products
    .filter((item) => item.photos.some((path) => path.startsWith("design/products/")))
    .map(({ name }) => name);

export const shopFiles = (shop: ShopFile) => [
  ...new Set([
    ...(shop.profile.logo ? [shop.profile.logo.file] : []),
    ...shop.categories.flatMap(({ photo }) => photo ?? []),
    ...shop.products.flatMap(({ photos }) => photos),
    ...shop.collections.map(({ photo }) => photo),
    ...shop.banners.map(({ photo }) => photo),
  ]),
];
