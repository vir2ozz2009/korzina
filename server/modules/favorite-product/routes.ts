import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import {
  type FavoriteProductStatus,
  favoriteChoiceInput,
  favoriteExampleInput,
  favoriteListInput,
  favoriteProgramCommand,
  favoriteResultInput,
  type SellerFavoriteProgram,
} from "../../../src/shared/contracts/favorite-product";
import { ApiError } from "../../../src/shared/errors";
import { authBodyLimit, authCommand } from "../../auth/request";
import { readSeller } from "../../auth/roles";
import { requireFeature } from "../../middleware/feature";
import { digest } from "../../middleware/idempotency";
import { executeCommand, readCommandResult } from "../../shop/commands";
import type { ShopEnv } from "../../shop/env";
import { readCustomer } from "../auth/service";
import { favoriteProducts } from "./assortment";
import { favoriteConfirmation, favoriteStatus, writeFavoriteChoice } from "./choice";
import { favoriteShopContext } from "./context";
import { favoriteExample, favoritePrices } from "./price-views";
import { readFavoriteProgram, sellerFavoriteProgram, writeFavoriteProgram } from "./program";

const buyerScope = (customer: string) => `favorite-product-choice:${customer}`;
const sellerScope = (actor: string) => `favorite-product-program:${actor}`;

function validation(result: { success: true } | { success: false; error: { issues: { path: PropertyKey[] }[] } }) {
  if (!result.success)
    throw new ApiError("VALIDATION", "Проверьте заполненные поля", {
      fields: result.error.issues.map(({ path }) => path.map(String).join(".")),
    });
}

async function telegramCustomer(env: ShopEnv["Bindings"], request: Request) {
  const customer = await readCustomer(env.db, request, env.shop.id);
  if (customer?.kind !== "telegram") throw new ApiError("UNAUTHORIZED", "Войдите через Telegram");
  return customer.subject;
}

type ProgramEnv = ShopEnv & { Variables: ShopEnv["Variables"] & { actor: string } };
export const favoriteProductSellerRoutes = new Hono<ProgramEnv>()
  .use(
    "*",
    async (c, next) => {
      c.header("Cache-Control", "private, no-store");
      await next();
    },
    requireFeature("favoriteProduct"),
  )
  .use("*", async (c, next) => {
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    if (seller.role !== "owner" && seller.teamRole !== "manager") throw new ApiError("FORBIDDEN", "Нет доступа");
    c.set("actor", seller.accountId);
    await next();
  })
  .post("/example", authBodyLimit, zValidator("json", favoriteExampleInput, validation), (c) =>
    c.json(favoriteExample(c.env, c.req.valid("json"))),
  )
  .get("/", (c) => c.json(sellerFavoriteProgram(c.env.storage, c.env.favoriteProductReset)))
  .get("/products", zValidator("query", favoriteListInput, validation), (c) =>
    c.json(favoriteProducts(c.env, c.req.valid("query"), null)),
  )
  .post("/", authBodyLimit, authCommand, zValidator("json", favoriteProgramCommand, validation), (c) => {
    const actor = c.get("actor");
    const result = executeCommand(c.env.storage, c.env.db, sellerScope(actor), c.get("command"), () => {
      const body = writeFavoriteProgram(
        c.env.storage,
        c.req.valid("json"),
        actor,
        Date.now(),
        c.env.favoriteProductReset,
      );
      c.env.changes.settings();
      if (c.req.valid("json").action !== "save") c.env.changes.pricingCustomer = null;
      return { status: 200, body };
    });
    return c.json(result.body);
  })
  .post("/result", authBodyLimit, zValidator("json", favoriteResultInput, validation), async (c) => {
    const key = await digest(c.req.valid("json").key);
    return c.json({
      result: readCommandResult<SellerFavoriteProgram>(c.env.db, sellerScope(c.get("actor")), key)?.body ?? null,
    });
  });

export const favoriteProductBuyerRoutes = new Hono<ShopEnv>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    await next();
  })
  .get("/prices", async (c) => c.json(favoritePrices(c.env, await telegramCustomer(c.env, c.req.raw))))
  .get("/", async (c) => c.json(favoriteStatus(c.env, await telegramCustomer(c.env, c.req.raw))))
  .get("/products", zValidator("query", favoriteListInput, validation), async (c) => {
    await telegramCustomer(c.env, c.req.raw);
    const { status, published, publishedRevision } = readFavoriteProgram(
      c.env.storage,
      undefined,
      c.env.favoriteProductReset,
    );
    if (!c.env.features.favoriteProduct || status !== "active" || !published || publishedRevision === null)
      throw new ApiError("FEATURE_DISABLED", "Программа отключена");
    return c.json(favoriteProducts(c.env, c.req.valid("query"), { terms: published, revision: publishedRevision }));
  })
  .get(
    "/confirmation/:variantId",
    zValidator("param", z.object({ variantId: z.string().min(1).max(120) }), validation),
    zValidator("query", z.object({ action: z.enum(["choose", "renew"]).default("choose") }), validation),
    async (c) =>
      c.json(
        favoriteConfirmation(
          c.env,
          await telegramCustomer(c.env, c.req.raw),
          c.req.valid("param").variantId,
          c.req.valid("query").action,
        ),
      ),
  )
  .post("/", authBodyLimit, authCommand, zValidator("json", favoriteChoiceInput, validation), async (c) => {
    const customer = await telegramCustomer(c.env, c.req.raw);
    if (!c.env.features.favoriteProduct) throw new ApiError("FEATURE_DISABLED", "Программа отключена");
    return c.json(
      executeCommand(c.env.storage, c.env.db, buyerScope(customer), c.get("command"), () => ({
        status: 200,
        body: writeFavoriteChoice(c.env, customer, c.req.valid("json")),
      })).body,
    );
  })
  .post("/result", authBodyLimit, zValidator("json", favoriteResultInput, validation), async (c) => {
    const key = await digest(c.req.valid("json").key);
    const customer = await telegramCustomer(c.env, c.req.raw);
    if (!c.env.features.favoriteProduct) throw new ApiError("FEATURE_DISABLED", "Программа отключена");
    return c.json({
      result: readCommandResult<FavoriteProductStatus>(c.env.db, buyerScope(customer), key)?.body ?? null,
    });
  });

export const favoriteProductPublicRoutes = new Hono<ShopEnv>().get("/", (c) => {
  c.header("Cache-Control", "no-store");
  const program = c.env.features.favoriteProduct
    ? readFavoriteProgram(c.env.storage, undefined, c.env.favoriteProductReset)
    : null;
  return c.json({
    ...favoriteShopContext(c.env.storage),
    program: program?.status === "active" ? program.published : null,
    programRevision: program?.status === "active" ? program.publishedRevision : null,
  });
});
