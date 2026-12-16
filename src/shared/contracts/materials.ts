import { z } from "zod";
import { catalogImageContract } from "./catalog";

export const materialKind = z.enum(["collections", "banners"]);
export type MaterialKind = z.infer<typeof materialKind>;
export const bannerBackground = z.enum(["white", "rose", "peach", "mint", "lilac", "blue", "sand", "dark"]);
export type BannerBackground = z.infer<typeof bannerBackground>;
const id = z.string().min(1).max(120);
const count = (value: string) => [...new Intl.Segmenter("ru", { granularity: "grapheme" }).segment(value)].length;
const title = z
  .string()
  .trim()
  .refine((value) => count(value) <= 30, "Не более 30 символов");
export const materialCrop = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  scale: z.number().min(0.1).max(3).default(1),
});
export const materialTextColor = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, "Введите цвет в формате #RRGGBB")
  .transform((value) => value.toUpperCase())
  .nullable();
export const materialDraft = z.object({
  title,
  titleColor: materialTextColor.optional(),
  textColor: materialTextColor.optional(),
  text: z
    .string()
    .trim()
    .refine((value) => count(value) <= 60, "Не более 60 символов")
    .default(""),
  products: z
    .array(id)
    .max(1000)
    .refine((ids) => new Set(ids).size === ids.length)
    .default([]),
  photoId: id.nullable().default(null),
  photoOrigin: z.enum(["product", "upload"]).default("product"),
  crop: materialCrop.default({ x: 0.5, y: 0.5, scale: 1 }),
  bannerView: z.enum(["side", "full", "image"]).default("side"),
  bannerBackground: bannerBackground.default("white"),
  action: z.enum(["none", "product", "collection"]).default("none"),
  targetId: id.nullable().default(null),
  endDate: z.iso.date().nullable().default(null),
});
export type MaterialDraft = z.infer<typeof materialDraft>;
export const materialSave = materialDraft.extend({
  expectedVersion: z.number().int().nonnegative().optional(),
  publish: z.boolean().default(false),
});
export type MaterialSave = z.infer<typeof materialSave>;
export const materialCommand = z.object({
  expectedVersion: z.number().int().nonnegative(),
  linksVersion: z.string().max(16000).optional(),
});
export type MaterialCommand = z.infer<typeof materialCommand>;
export const materialMove = z.object({
  id,
  beforeId: id.nullable(),
  expectedVersion: z.number().int().nonnegative(),
});
export const materialOrderInput = z.union([
  materialMove,
  z.object({
    moves: z
      .array(materialMove.omit({ expectedVersion: true }))
      .min(1)
      .max(100),
    expectedVersion: z.number().int().nonnegative(),
  }),
]);
export const materialPageInput = z.object({
  cursor: z.string().max(2000).optional(),
  q: z.string().trim().max(180).optional(),
});
export const materialContract = materialDraft.extend({
  titleColor: materialTextColor.default(null),
  textColor: materialTextColor.default(null),
  bannerBackground: bannerBackground.catch("white"),
  id,
  kind: materialKind,
  version: z.number().int(),
  published: z.boolean(),
  expiresAt: z.number().nullable(),
  expired: z.boolean(),
  targetName: z.string(),
  status: z.string(),
  productCount: z.number().int(),
  photo: catalogImageContract.nullable(),
  resolvedPhotoId: id.nullable(),
});
export type Material = z.infer<typeof materialContract>;
export const materialPage = z.object({
  items: z.array(materialContract),
  next: z.string().nullable(),
  orderVersion: z.number().int(),
});
export type MaterialPage = z.infer<typeof materialPage>;
export const materialsSpec = z
  .object({
    collections: z.array(materialDraft.extend({ key: id.describe("Стабильный ключ подборки") })),
    banners: z.array(materialDraft.extend({ key: id.describe("Стабильный ключ баннера") })),
  })
  .describe(
    "Материалы витрины: порядок товаров и материалов, фото с собственным кадром, действие и дата баннера; без автоматической публикации",
  );
