import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import type { Permission } from "../../../src/shared/contracts/auth";
import { ApiError } from "../../../src/shared/errors";
import { validationFailure } from "../../auth/request";
import { builderAccountId } from "../../auth/roles";
import { digest, newToken, tokenHash } from "../../auth/tokens";
import { scheduleSellerCleanup } from "../cleanup";

// Агент-сборщик (docs/shop-spec-prompt.md) наполняет черновик штатными командами продавца.
// Только хеш ключа лежит в platform_settings: ключ меняется и отзывается без выпуска.
export const builderKeySetting = "shop-builder-key-hash";
export const builderName = "Сборщик Korzina";
// Наполнение без денег, заказов, команды, бота и запуска (нет "publish").
export const builderPermissions: readonly Permission[] = [
  "products",
  "stock",
  "payment_methods",
  "shop_settings",
  "shop_audit",
];
export const builderTtl = 12 * 3_600;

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

export async function builderSession(database: D1Database, key: string | undefined, slug: string) {
  await verifyKey(database, key);
  const shop = await database
    .withSession("first-primary")
    .prepare("SELECT id,status FROM shops WHERE slug=?")
    .bind(slug)
    .first<{ id: string; status: string }>();
  if (!shop) throw new ApiError("SHOP_NOT_FOUND", "Магазин не найден");
  if (shop.status !== "draft") throw new ApiError("FORBIDDEN", "Сборщик работает только с черновиком");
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

export const builderRoutes = new Hono<{ Bindings: Env }>().post(
  "/session",
  zValidator("json", z.strictObject({ slug: z.string().regex(/^[a-z0-9-]{3,63}$/u) }), validationFailure),
  async (c) => {
    c.header("Cache-Control", "private, no-store");
    const session = await builderSession(
      c.env.PLATFORM,
      c.req.header("x-korzina-builder-key"),
      c.req.valid("json").slug,
    );
    return c.json(session);
  },
);
