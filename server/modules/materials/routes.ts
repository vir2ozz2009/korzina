import { zValidator } from "@hono/zod-validator";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { catalogListInput } from "../../../src/shared/contracts/catalog-list";
import {
  materialCommand,
  materialDraft,
  materialKind,
  materialOrderInput,
  materialPageInput,
  materialSave,
} from "../../../src/shared/contracts/materials";
import { ApiError } from "../../../src/shared/errors";
import { authCommand, validationFailure } from "../../auth/request";
import { readSeller, type Seller } from "../../auth/roles";
import { executeCommand } from "../../shop/commands";
import type { ShopEnv } from "../../shop/env";
import { readProduct } from "../catalog/service";
import { writesSellerCatalog } from "../seller-catalog/access";
import { previewMaterial } from "./preview";
import { previewCollectionPage } from "./preview-page";
import { materialProducts } from "./products";
import { materialLinks, productMaterialLinks, readHomeMaterials, readMaterial, readMaterials } from "./read";
import { changeMaterial, moveMaterial, saveMaterial } from "./write";

function materialValidation(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  if (result.success) return;
  const color = result.error?.issues.find((issue) => ["titleColor", "textColor"].includes(String(issue.path.at(-1))));
  if (color) throw new ApiError("VALIDATION", "Введите цвет в формате #RRGGBB", { field: color.path.at(-1) });
  validationFailure(result);
}

type MaterialEnv = ShopEnv & { Variables: ShopEnv["Variables"] & { seller: Seller } };
const params = zValidator(
  "param",
  z.object({ kind: materialKind, id: z.string().min(1).max(120).optional() }),
  validationFailure,
);
function command<T>(c: Context<MaterialEnv>, execute: () => T) {
  const result = executeCommand(
    c.env.storage,
    c.env.db,
    `seller:materials:${c.get("seller").accountId}`,
    c.get("command"),
    () => {
      const body = execute();
      c.env.changes.catalog();
      return { body, status: 200 };
    },
  );
  return c.json(result.body);
}
export const materialPublicRoutes = new Hono<ShopEnv>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    await next();
  })
  .get("/home", (c) => c.json(readHomeMaterials(c.env.storage, c.env.shop.id)))
  .get("/collections", zValidator("query", materialPageInput, validationFailure), (c) =>
    c.json(readMaterials(c.env.storage, c.env.shop.id, "collections", c.req.valid("query").cursor, true)),
  )
  .get("/collections/:id", (c) => {
    const row = readMaterial(c.env.storage, c.env.shop.id, "collections", c.req.param("id"), true);
    if (row.status !== "Показывается") throw new ApiError("NOT_FOUND", "Подборка недоступна");
    return c.json(row);
  });
export const materialSellerRoutes = new Hono<MaterialEnv>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    if (!writesSellerCatalog(seller)) throw new ApiError("FORBIDDEN", "Недостаточно прав");
    c.set("seller", seller);
    await next();
  })
  .get("/home", (c) => c.json(readHomeMaterials(c.env.storage, c.env.shop.id, c.env.media.MEDIA_PUBLIC_URL)))
  .get("/product/:id", (c) =>
    c.json(
      readProduct(
        c.env.storage,
        c.req.param("id"),
        c.env.shop.id,
        c.env.media.MEDIA_PUBLIC_URL,
        c.env.features.promotions,
      ),
    ),
  )
  .get("/links", zValidator("query", z.object({ ids: z.string().max(4000) }), validationFailure), (c) =>
    c.json(productMaterialLinks(c.env.storage, c.req.valid("query").ids.split(",").filter(Boolean))),
  )
  .get("/products", zValidator("query", z.object({ ids: z.string().max(125000) }), validationFailure), (c) =>
    c.json(
      materialProducts(
        c.env.storage,
        c.env.shop.id,
        c.req.valid("query").ids.split(",").filter(Boolean),
        c.env.media.MEDIA_PUBLIC_URL,
      ),
    ),
  )
  .get("/links/:id", (c) => c.json(materialLinks(c.env.storage, c.req.param("id"))))
  .get("/:kind", params, zValidator("query", materialPageInput, validationFailure), (c) =>
    c.json(
      readMaterials(
        c.env.storage,
        c.env.shop.id,
        c.req.valid("param").kind,
        c.req.valid("query").cursor,
        false,
        c.env.media.MEDIA_PUBLIC_URL,
      ),
    ),
  )
  .get("/:kind/:id", params, (c) =>
    c.json(
      readMaterial(
        c.env.storage,
        c.env.shop.id,
        c.req.valid("param").kind,
        c.req.param("id"),
        false,
        c.env.media.MEDIA_PUBLIC_URL,
      ),
    ),
  )
  .use(
    "*",
    bodyLimit({
      maxSize: 150_000,
      onError: () => {
        throw new ApiError("PAYLOAD_TOO_LARGE", "Слишком большой запрос");
      },
    }),
  )
  .post(
    "/:kind/preview",
    params,
    zValidator("json", z.object({ draft: materialDraft, id: z.string().optional() }), materialValidation),
    (c) =>
      c.json(
        previewMaterial(
          c.env,
          c.req.valid("param").kind,
          c.req.valid("json").draft,
          c.get("seller").accountId,
          c.req.valid("json").id,
        ),
      ),
  )
  .post(
    "/collections/preview-page",
    zValidator("json", z.object({ draft: materialDraft, input: catalogListInput }), validationFailure),
    async (c) => c.json(await previewCollectionPage(c.env, c.req.valid("json").draft, c.req.valid("json").input)),
  )
  .use("*", authCommand)
  .post("/:kind", params, zValidator("json", materialSave, materialValidation), (c) =>
    command(c, () => saveMaterial(c.env, c.get("seller").accountId, c.req.valid("param").kind, c.req.valid("json"))),
  )
  .post("/:kind/order", params, zValidator("json", materialOrderInput, validationFailure), (c) =>
    command(c, () => moveMaterial(c.env, c.req.valid("param").kind, c.req.valid("json"))),
  )
  .post("/:kind/:id", params, zValidator("json", materialSave, materialValidation), (c) =>
    command(c, () =>
      saveMaterial(c.env, c.get("seller").accountId, c.req.valid("param").kind, c.req.valid("json"), c.req.param("id")),
    ),
  )
  .post("/:kind/:id/hide", params, zValidator("json", materialCommand, validationFailure), (c) =>
    command(c, () => changeMaterial(c.env, c.req.valid("param").kind, c.req.param("id"), c.req.valid("json"), false)),
  )
  .post("/:kind/:id/delete", params, zValidator("json", materialCommand, validationFailure), (c) =>
    command(c, () => changeMaterial(c.env, c.req.valid("param").kind, c.req.param("id"), c.req.valid("json"), true)),
  );
