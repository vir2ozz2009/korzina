import { createMiddleware } from "hono/factory";
import { type Permission, permissionSchema, type Role, roleSchema } from "../../src/shared/contracts/auth";
import { type StaffRole, staffRole } from "../../src/shared/contracts/staff";
import { ApiError } from "../../src/shared/errors";
import { credential, sellerCookie } from "./cookies";
import { sessionLimiter } from "./session-limit";
import { tokenHash } from "./tokens";

export const builderAccountId = "shop-builder";
/** Магазин, который сборщик открыл сам и у которого ещё ни разу не было владельца. */
export const builderOpenedSql = (shop: string) => `(EXISTS(SELECT 1 FROM platform_audit WHERE shop_id=${shop}
  AND actor_id='${builderAccountId}' AND action='shop.status')
  AND NOT EXISTS(SELECT 1 FROM memberships WHERE shop_id=${shop} AND role='owner'))`;
export const builderMayEdit = (status: string | null, openedByBuilder: number) =>
  status === "draft" || (status === "active" && !!openedByBuilder);

const employeeDefaults: readonly Permission[] = ["orders", "assembly", "chat", "products", "stock"];
export function effectiveSellerPermissions(granted: Permission[], legacyEmployee: boolean) {
  return legacyEmployee ? [...new Set([...employeeDefaults, ...granted])] : granted;
}
export type Seller = { accountId: string; role: Role; teamRole?: StaffRole; permissions: Permission[] };
export type SellerEnv = { Bindings: Env; Variables: { seller: Seller; shopId: string } };

export function managesSettings(seller: Seller) {
  return seller.role === "owner" || seller.permissions.includes("shop_settings");
}

export function checkSettingsAccess(seller: Seller) {
  if (seller.teamRole && !managesSettings(seller)) throw new ApiError("FORBIDDEN", "Недостаточно прав");
}

const limitSeller = sessionLimiter();
export const authenticateSeller = createMiddleware<SellerEnv>(async (c, next) => {
  const seller = await readSeller(c.req.raw, c.env.PLATFORM, c.get("shopId"));
  c.set("seller", seller);
  limitSeller(c, `${c.get("shopId")}:${seller.accountId}`);
  await next();
});
export async function readSeller(request: Request, platform: D1Database, shopId: string): Promise<Seller> {
  const token = credential(request, sellerCookie);
  if (!token) throw new ApiError("UNAUTHORIZED", "Войдите в кабинет");
  return readSellerSession(platform, await tokenHash(token), shopId);
}

export async function readSellerSession(platform: D1Database, hash: string, shopId: string): Promise<Seller> {
  // A fresh first-primary join for EVERY request: no cached rights or replica lag after revocation.
  const row = await platform
    .withSession("first-primary")
    .prepare(`
    SELECT s.account_id AS accountId, m.role, m.permissions, m.team_role AS teamRole,
    (SELECT status FROM shops WHERE id = ?1) AS shopStatus,
    ${builderOpenedSql("?1")} AS openedByBuilder
    FROM seller_sessions s JOIN accounts a ON a.id=s.account_id LEFT JOIN memberships m
    ON m.account_id = s.account_id AND m.shop_id = ?1 AND m.revoked_at IS NULL
    AND (s.shop_id = m.shop_id OR (s.shop_id IS NULL AND a.telegram_id IS NULL))
    WHERE s.token_hash = ?2 AND s.expires_at > ?3
  `)
    .bind(shopId, hash, Date.now())
    .first<{
      accountId: string;
      role: string | null;
      permissions: string | null;
      teamRole: string | null;
      shopStatus: string | null;
      openedByBuilder: number;
    }>();
  if (!row) throw new ApiError("UNAUTHORIZED", "Сессия недействительна");
  // Сборщик правит черновик и магазин, который открыл сам, до подключения владельца. Дальше права гаснут сами.
  if (row.accountId === builderAccountId && !builderMayEdit(row.shopStatus, row.openedByBuilder))
    throw new ApiError("FORBIDDEN", "Нет доступа к магазину");
  const role = roleSchema.safeParse(row.role);
  if (!role.success) throw new ApiError("FORBIDDEN", "Нет доступа к магазину");
  const team = staffRole.safeParse(row.teamRole);
  if (role.data === "employee" && row.teamRole !== null && !team.success)
    throw new ApiError("FORBIDDEN", "Нет доступа к магазину");
  let granted: Permission[];
  try {
    granted = permissionSchema.array().parse(JSON.parse(row.permissions ?? "[]"));
  } catch {
    throw new ApiError("FORBIDDEN", "Нет доступа к магазину");
  }
  return {
    accountId: row.accountId,
    role: role.data,
    ...(role.data === "employee" && team.success && { teamRole: team.data }),
    permissions: effectiveSellerPermissions(granted, role.data === "employee" && row.teamRole === null),
  };
}
export function requireRole(...roles: Role[]) {
  return createMiddleware<SellerEnv>(async (c, next) => {
    if (!roles.includes(c.get("seller").role)) throw new ApiError("FORBIDDEN", "Недостаточно прав");
    await next();
  });
}
export function requirePermission(permission: Permission) {
  return createMiddleware<SellerEnv>(async (c, next) => {
    const seller = c.get("seller");
    if (seller.role !== "owner" && !seller.permissions.includes(permission))
      throw new ApiError("FORBIDDEN", "Недостаточно прав");
    await next();
  });
}
