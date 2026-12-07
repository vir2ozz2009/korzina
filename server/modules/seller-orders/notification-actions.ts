import { permissionSchema, roleSchema } from "../../../src/shared/contracts/auth";
import { staffRole } from "../../../src/shared/contracts/staff";
import { ApiError } from "../../../src/shared/errors";
import type { Seller } from "../../auth/roles";
import { digest } from "../../middleware/idempotency";
import { staffBot } from "../../platform/team/bot";
import { staffRecipientPermissions, staffRecipients } from "../../platform/team/notifications";
import type { ShopEnv } from "../../shop/env";
import { buyerOrderRow } from "../checkout/buyer-orders";
import { answerChanges } from "../order-changes/composition";
import { changeTime } from "../order-changes/time";
import { runCatalogBulk } from "../seller-catalog/bulk";
import { changeSellerOrder } from "./command";
import { rowFor } from "./notification-card";

type Action = {
  bot: string;
  recipient: string;
  side: string;
  operation: string;
  object_id: string;
  revision: number;
  payload: string;
  result: string | null;
  expires_at: number;
};
export async function notificationAction(env: ShopEnv["Bindings"], telegram: string, bot: string, token: string) {
  const { storage } = env;
  if ((await staffBot(env.platform, env.shop.id))?.id !== bot) return "Недостаточно прав";
  const action = storage.sql
    .exec<Action>("SELECT * FROM notification_actions WHERE token=? AND bot=? AND recipient=?", token, bot, telegram)
    .toArray()[0];
  if (!action) return "Недостаточно прав";
  let actor: Seller | undefined;
  if (action.side === "seller") {
    const permissions = permissionSchema
      .array()
      .parse(await staffRecipientPermissions(env.platform, env.shop.id, bot, telegram));
    const row = await env.platform
      .withSession("first-primary")
      .prepare(
        "SELECT m.account_id AS accountId,m.role,m.team_role AS teamRole FROM memberships m JOIN accounts a ON a.id=m.account_id WHERE m.shop_id=? AND a.telegram_id=? AND m.revoked_at IS NULL",
      )
      .bind(env.shop.id, telegram)
      .first<{ accountId: string; role: string; teamRole: string | null }>();
    if (
      !(
        await staffRecipients(
          env.platform,
          env.shop.id,
          bot,
          telegram,
          action.operation === "hide" ? "lowStock" : "newOrders",
        )
      ).length
    )
      return "Недостаточно прав";
    if (!row || !permissions.includes(action.operation === "hide" ? "products" : "orders")) return "Недостаточно прав";
    actor = {
      accountId: row.accountId,
      role: roleSchema.parse(row.role),
      permissions,
      ...(staffRole.safeParse(row.teamRole).success ? { teamRole: staffRole.parse(row.teamRole) } : {}),
    };
  } else if (action.operation !== "promoOff") {
    try {
      buyerOrderRow(storage, `telegram:${telegram}`, Number(action.object_id));
    } catch {
      return "Недостаточно прав";
    }
  }
  const identity = {
    key: await digest(`notify:${token}:${telegram}`),
    fingerprint: await digest(JSON.stringify(action)),
  };
  try {
    return storage.transactionSync(() => {
      const current = storage.sql.exec<Action>("SELECT * FROM notification_actions WHERE token=?", token).one();
      if (current.result) return current.result;
      if (current.expires_at <= Date.now()) return "Предложение больше не действует";
      const payload = JSON.parse(current.payload);
      let result = "Ответ уже сохранён";
      if (current.operation === "promoOff") {
        if (
          !storage.sql
            .exec(
              "SELECT 1 FROM personal_offer_links WHERE offer_id=? AND customer=?",
              current.object_id,
              `telegram:${telegram}`,
            )
            .toArray().length
        )
          return "Недостаточно прав";
        storage.sql.exec(
          "INSERT INTO promo_preferences(customer,enabled,revision) VALUES(?,0,1) ON CONFLICT(customer) DO UPDATE SET enabled=0,revision=revision+1 WHERE enabled<>0",
          `telegram:${telegram}`,
        );
        result = "Больше не будем присылать скидки этого магазина";
      } else if (current.operation === "hide" && actor) {
        const product = storage.sql
          .exec<{ visible: number; revision: number; stock: number | null; stockRevision: number }>(
            "SELECT p.visible,p.revision,v.stock,v.stock_revision AS stockRevision FROM products p JOIN variants v ON v.product_id=p.id WHERE p.id=? AND v.id=?",
            current.object_id,
            payload.variantId,
          )
          .toArray()[0];
        if (!product) return "Недостаточно прав";
        if (!product.visible) return "Товар уже скрыт";
        if (product.stock !== 0 || product.stockRevision !== current.revision)
          return "Остаток изменился — откройте товар";
        const changed = runCatalogBulk(env, {
          products: [{ id: current.object_id, revision: product.revision }],
          action: { kind: "hide" },
        });
        if (changed.failed.length) throw new ApiError("VERSION_CONFLICT", "Остаток изменился — откройте товар");
        env.changes.catalog();
        result = "Товар скрыт";
      } else {
        const number = Number(current.object_id),
          row = rowFor(storage, number);
        if (!row) return "Недостаточно прав";
        if (current.operation === "accept" && actor) {
          if (row.status !== "placed") return "Заказ уже принят";
          changeSellerOrder(env, actor, number, { action: "accept", expectedRevision: current.revision }, identity);
          result = "Заказ принят";
        } else if (current.operation === "composition") {
          answerChanges(
            env,
            `telegram:${telegram}`,
            number,
            {
              expectedVersion: current.revision,
              changeId: payload.changeId,
              lineId: payload.lineId,
              confirmedLineMinor: payload.confirmedLineMinor,
              decision: "accept",
            },
            identity,
          );
          result = "Замена согласована";
        } else if (current.operation === "time") {
          changeTime(
            env,
            { side: "buyer", id: `telegram:${telegram}` },
            number,
            { action: "accept", expectedVersion: current.revision, changeId: payload.changeId },
            identity,
          );
          result = "Новое время согласовано";
        } else return "Недостаточно прав";
      }
      storage.sql.exec("UPDATE notification_actions SET result=? WHERE token=?", result, token);
      return result;
    });
  } catch (error) {
    return error instanceof ApiError
      ? error.code === "FORBIDDEN"
        ? "Недостаточно прав"
        : error.code === "VERSION_CONFLICT" || error.code === "CHANGE_EXPIRED"
          ? "Предложение больше не действует"
          : error.message
      : "Не удалось выполнить. Откройте заказ";
  }
}
