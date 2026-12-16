import type { Cart } from "../../../src/shared/contracts/cart";
import { managedBot } from "../../platform/admin/shop-bot";
import { readFeatureSnapshot } from "../../platform/features";
import type { ShopEnv } from "../../shop/env";
import { readCustomerWith } from "../auth/service";
import type { FavoriteProductProjection } from "./projection";

export function favoriteCartState(projection: FavoriteProductProjection | null): Cart["favoriteProduct"] {
  if (!projection) return;
  const { program, programRevision, choiceRevision, current, future, activeProductId, nextChangeAt } = projection;
  return {
    rateBps: program.rateBps,
    programRevision,
    choiceRevision,
    currentProductId: current?.productId ?? null,
    futureProductId: future?.productId ?? null,
    activeProductId,
    nextChangeAt,
  };
}

// Fold the presence check into session authentication. Only a configured program needs
// a primary D1 read. The actual program and choice are reread inside the cart/checkout transaction.
export async function readPricingCustomer(env: ShopEnv["Bindings"], request: Request) {
  const customer = await readCustomerWith(
    request,
    env.shop.id,
    (sessionId) =>
      env.storage.sql
        .exec<{
          subject: string;
          kind: "guest" | "telegram";
          expiresAt: number;
          configured: number;
          applications: number;
          regular: number;
        }>(
          `SELECT subject,kind,expires_at AS expiresAt,EXISTS(SELECT 1 FROM settings WHERE key='application-cart:'||sessions.subject) AS applications,CASE WHEN kind='telegram' THEN EXISTS(SELECT 1 FROM settings WHERE key='regular_program') ELSE 0 END AS regular,CASE WHEN kind='telegram' THEN EXISTS(
    SELECT 1 FROM settings WHERE key='favorite_product_program' AND json_extract(value,'$.status')='active') ELSE 0 END AS configured
    FROM sessions WHERE token_hash=?`,
          sessionId,
        )
        .toArray()[0],
  );
  if (customer?.configured || customer?.applications) {
    const fresh = await readFeatureSnapshot(env.platform, env.shop.id);
    env.features = {
      ...env.features,
      favoriteProduct: fresh.features.favoriteProduct,
      madeToOrder: fresh.features.madeToOrder,
    };
    env.favoriteProductReset = fresh.favoriteProductReset;
  }
  if (customer?.regular) {
    const bot = await managedBot(env.platform, env.shop.id);
    env.regularTelegram = !!(bot?.token && bot.telegramId);
  }
  return customer;
}
