import type { ShopChange } from "../../../src/shared/contracts/admin";
import { ApiError } from "../../../src/shared/errors";
import { currencyCodes, timeZones } from "../../../src/shared/region-data";
import { THEME_PRESETS, validateCustomColor } from "../../../src/shared/theme-presets";
import type { AuthSecrets } from "../../auth/config";
import { prepareAddressChange } from "./address-readiness";
import { slugAvailability } from "./registry";
import type { PreparedChange } from "./shop-change";
import type { ManagedShop } from "./shop-detail";

export async function validateAddress(database: D1Database, next: string, env: AuthSecrets & Pick<Env, "APP_ENV">) {
  const status = await slugAvailability(database, next, env);
  if (!status.available) throw new ApiError(status.code, status.message);
}

export async function dataChange(
  database: D1Database,
  shop: ManagedShop,
  input: Extract<ShopChange, { action: "data" }>,
  currencyLocked: boolean,
  env: AuthSecrets & Pick<Env, "APP_ENV">,
): Promise<PreparedChange> {
  const { name, country, currency, timeZone, theme } = input;
  if (!currencyCodes.includes(currency) || !timeZones.includes(timeZone))
    throw new ApiError("VALIDATION", "Проверьте валюту и часовой пояс");
  if ("custom" in theme ? !validateCustomColor(theme.custom).ok : !THEME_PRESETS.some(({ id }) => id === theme.preset))
    throw new ApiError("VALIDATION", "Проверьте цвет оформления");
  if (currencyLocked && shop.currency && shop.currency !== currency)
    throw new ApiError("CURRENCY_LOCKED", "Валюта закреплена после первого заказа");
  const slug = input.slug ?? shop.slug;
  if (slug !== shop.slug && shop.status !== "draft")
    throw new ApiError("SLUG_LOCKED", "Адрес можно изменить только в черновике");
  if (slug !== shop.slug) {
    await validateAddress(database, slug, env);
    if (env.APP_ENV === "production") await prepareAddressChange(database, shop.id, shop.version, slug);
  }
  const staged = slug !== shop.slug && env.APP_ENV === "production";
  const statements = [
    database
      .prepare(
        staged
          ? "UPDATE shops SET name=?,slug=CASE WHEN EXISTS (SELECT 1 FROM domains d JOIN platform_settings p ON p.key=? AND p.value=? WHERE d.host=? AND d.shop_id=shops.id) THEN ? ELSE NULL END,country=?,currency=?,time_zone=?,theme=? WHERE id=?"
          : "UPDATE shops SET name=?,slug=?,country=?,currency=?,time_zone=?,theme=? WHERE id=?",
      )
      .bind(
        ...(staged
          ? [
              name,
              `address-change-pending:${shop.id}`,
              slug,
              `${slug}.korzina.app`,
              slug,
              country,
              currency,
              timeZone,
              JSON.stringify(theme),
              shop.id,
            ]
          : [name, slug, country, currency, timeZone, JSON.stringify(theme), shop.id]),
      ),
  ];
  if (slug !== shop.slug) {
    const suffix = env.APP_ENV === "production" ? "korzina.app" : "demo.korzina.app";
    if (staged) {
      statements.push(
        database.prepare("DELETE FROM domains WHERE shop_id=? AND host=?").bind(shop.id, `${shop.slug}.${suffix}`),
        database
          .prepare("DELETE FROM platform_settings WHERE key=? AND value=?")
          .bind(`address-change-pending:${shop.id}`, slug),
      );
    } else
      statements.push(
        database
          .prepare("UPDATE domains SET host=? WHERE shop_id=? AND host=?")
          .bind(`${slug}.${suffix}`, shop.id, `${shop.slug}.${suffix}`),
      );
  }
  return {
    action: "shop.data",
    changed: {
      from: {
        name: shop.name,
        slug: shop.slug,
        country: shop.country,
        currency: shop.currency,
        timeZone: shop.timeZone,
        theme: shop.theme && JSON.parse(shop.theme),
      },
      to: { name, slug, country, currency, timeZone, theme },
    },
    statements,
  };
}
