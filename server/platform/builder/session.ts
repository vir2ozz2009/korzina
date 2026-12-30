import { exports } from "cloudflare:workers";
import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { shopDraftInput } from "../../../src/shared/contracts/admin";
import type { Permission } from "../../../src/shared/contracts/auth";
import { openDraftInput } from "../../../src/shared/contracts/launch";
import { ApiError } from "../../../src/shared/errors";
import type { AuthSecrets } from "../../auth/config";
import { authBodyLimit, authCommand, validationFailure } from "../../auth/request";
import { builderAccountId, builderMayEdit, builderOpenedSql } from "../../auth/roles";
import { digest, newToken, tokenHash } from "../../auth/tokens";
import type { CommandVariables } from "../../middleware/idempotency";
import { completeDraftAddress } from "../admin/address-readiness";
import { createDraft } from "../admin/registry";
import { scheduleSellerCleanup } from "../cleanup";
import { invalidateShopAddress } from "../resolve-shop";
import { shopContexts } from "../shop-context";
import { storefrontUrl } from "../storefront-url";

// Агент-сборщик (docs/shop-spec-prompt.md) создаёт черновик и наполняет его штатными командами продавца.
// Только хеш ключа лежит в platform_settings: ключ меняется и отзывается без выпуска.
export const builderKeySetting = "shop-builder-key-hash";
const builderName = "Сборщик Korzina";
// Наполнение без денег, заказов, команды и бота. Открывает магазин только сам ключ — отдельной командой ниже.
const builderPermissions: readonly Permission[] = [
  "products",
  "stock",
  "payment_methods",
  "shop_settings",
  "shop_audit",
];
const builderTtl = 12 * 3_600;

const denied = () => new ApiError("UNAUTHORIZED", "Ключ сборщика недействителен");

async function verifyKey(database: D1Database, key: string | undefined) {
  if (!key || !/^[a-f0-9]{64}$/u.test(key)) throw denied();
  const row = await database
    .withSession("first-primary")
    .prepare("SELECT value FROM platform_settings WHERE key=?")
    .bind(builderKeySetting)
    .first<{ value: string | null }>();
  if (!row?.value || row.value !== (await digest(key))) throw denied();
}

async function builderDraft(database: D1Database, slug: string) {
  const shop = await database
    .withSession("first-primary")
    .prepare(`SELECT id,name,slug,status,country,currency,time_zone AS timeZone,
      EXISTS(SELECT 1 FROM memberships WHERE shop_id=shops.id AND role='owner' AND revoked_at IS NULL) AS hasOwner,
      ${builderOpenedSql("shops.id")} AS openedByBuilder
      FROM shops WHERE slug=?`)
    .bind(slug)
    .first<{
      id: string;
      name: string;
      slug: string;
      status: string;
      country: string | null;
      currency: string | null;
      timeZone: string | null;
      hasOwner: number;
      openedByBuilder: number;
    }>();
  if (!shop) throw new ApiError("SHOP_NOT_FOUND", "Магазин не найден");
  if (!builderMayEdit(shop.status, shop.openedByBuilder))
    throw new ApiError("FORBIDDEN", "Сборщик работает с черновиком и своим магазином до подключения владельца");
  const { openedByBuilder: _, ...rest } = shop;
  return rest;
}

async function builderSession(database: D1Database, slug: string) {
  const shop = await builderDraft(database, slug);
  const token = newToken();
  const expiresAt = Date.now() + builderTtl * 1000;
  await database.batch([
    database.prepare("INSERT INTO accounts(id) VALUES(?) ON CONFLICT(id) DO NOTHING").bind(builderAccountId),
    database
      .prepare(
        `INSERT INTO memberships(shop_id,account_id,role,permissions,team_role,display_name)
         VALUES(?,?,'employee',?,'manager',?)
         ON CONFLICT(shop_id,account_id) DO UPDATE SET role='employee',permissions=excluded.permissions,
         team_role='manager',display_name=excluded.display_name,revoked_at=NULL,version=memberships.version+1`,
      )
      .bind(shop.id, builderAccountId, JSON.stringify(builderPermissions), builderName),
    database
      .prepare("INSERT INTO seller_sessions(token_hash,account_id,expires_at,shop_id) VALUES(?,?,?,?)")
      .bind(await tokenHash(token), builderAccountId, expiresAt, shop.id),
  ]);
  await scheduleSellerCleanup();
  return { token, shopId: shop.id, slug, expiresAt };
}

const slugInput = z.strictObject({ slug: z.string().regex(/^[a-z0-9-]{3,63}$/u) });

export const builderRoutes = new Hono<{ Bindings: Env & AuthSecrets; Variables: CommandVariables }>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    await verifyKey(c.env.PLATFORM, c.req.header("x-korzina-builder-key"));
    await next();
  })
  .post("/shops", authBodyLimit, authCommand, zValidator("json", shopDraftInput, validationFailure), async (c) => {
    const { id } = await createDraft(c.env.PLATFORM, c.env, builderAccountId, c.get("command"), c.req.valid("json"));
    if (c.env.APP_ENV === "production") await completeDraftAddress(c.env.PLATFORM, id);
    return c.json({ id }, 201);
  })
  // Сверка магазина до записи и проверка готовности после неё.
  .get("/shops/:slug", zValidator("param", slugInput, validationFailure), async (c) => {
    const shop = await builderDraft(c.env.PLATFORM, c.req.valid("param").slug);
    if (c.env.APP_ENV === "production") await completeDraftAddress(c.env.PLATFORM, shop.id);
    const readiness = await exports.Shop.get(exports.Shop.idFromName(shop.id)).launchReadiness(shop.id);
    return c.json({
      ...shop,
      hasOwner: !!shop.hasOwner,
      storefrontUrl: storefrontUrl(c.req.url, c.env.APP_ENV, shop.slug),
      readiness,
    });
  })
  // Открывает только черновик, который сборщик наполнял сам, и только без пробелов готовности.
  .post(
    "/shops/:slug/open",
    authBodyLimit,
    authCommand,
    zValidator("param", slugInput, validationFailure),
    zValidator("json", openDraftInput, validationFailure),
    async (c) => {
      const id = await c.env.PLATFORM.withSession("first-primary")
        .prepare("SELECT id FROM shops WHERE slug=?")
        .bind(c.req.valid("param").slug)
        .first<string>("id");
      if (!id) throw new ApiError("SHOP_NOT_FOUND", "Магазин не найден");
      const response = await exports.Shop.get(exports.Shop.idFromName(id)).launchDraft(id, {
        actor: builderAccountId,
        via: "builder",
        command: c.get("command"),
        revision: c.req.valid("json").revision,
      });
      if (!response.ok) throw new ApiError(response.code, response.message, response.details);
      shopContexts.invalidate(id);
      await invalidateShopAddress(c.env.APP_ENV, response.result.slug).catch(() => {});
      return c.json(response.result);
    },
  )
  .post("/session", zValidator("json", slugInput, validationFailure), async (c) =>
    c.json(await builderSession(c.env.PLATFORM, c.req.valid("json").slug)),
  );
