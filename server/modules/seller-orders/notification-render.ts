import type { AuthSecrets } from "../../auth/config";
import { staffRecipientPermissions } from "../../platform/team/notifications";
import { promoDelivery } from "../personal-offers/notification";
import { regularMessage } from "../regular-orders/reminders";
import { orderCard } from "./notification-card";
import {
  type Button,
  type CardContext,
  type Delivery,
  saveAction,
  notificationSide as side,
} from "./notification-model";
export async function renderNotifications(
  storage: DurableObjectStorage,
  env: Env & AuthSecrets,
  shop: string,
  bot: { id: string },
  accepted: Delivery[],
  context: CardContext,
  status: string,
  now: number,
) {
  const sql = storage.sql;
  if (accepted.every((e) => e.kind === "chat"))
    accepted = [
      {
        ...accepted[accepted.length - 1],
        created_at: Math.min(...accepted.map((e) => e.created_at)),
        due_at: Math.max(...accepted.map((e) => e.due_at)),
      },
    ];
  let event = accepted.at(-1) as Delivery;
  const recipient = event.chat,
    kind = side(event);
  const permissions = kind === "seller" ? await staffRecipientPermissions(env.PLATFORM, shop, bot.id, recipient) : [];
  let body:
    | { text: string; reply_markup?: { inline_keyboard: Button[][] }; sound: boolean; revision: number }
    | undefined;
  try {
    if (kind === "promo") body = promoDelivery(storage, context, event, bot.id, now);
    else if (kind === "regular")
      body =
        status === "active"
          ? {
              ...regularMessage(
                storage,
                { recipient, order_number: event.order_number ?? 0 },
                context.zone ?? "UTC",
                new URL(context.buyerUrl),
                now,
              ),
              sound: true,
              revision: 0,
            }
          : undefined;
    else if (event.kind === "stock") {
      const variant = sql
        .exec<{ stock: number | null; visible: number; name: string; stockRevision: number }>(
          "SELECT v.stock,(v.visible AND p.visible AND p.published) AS visible,p.name,v.stock_revision AS stockRevision FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id=? AND v.product_id=?",
          event.variant_id,
          event.product_id,
        )
        .toArray()[0];
      if (
        variant?.visible &&
        variant.stock !== null &&
        (event.remaining === 0 ? variant.stock === 0 : variant.stock > 0 && variant.stock <= 5)
      ) {
        const url = new URL(context.sellerUrl);
        url.searchParams.set("product", event.product_id ?? "");
        const buttons: Button[] = [{ text: "Изменить остаток", web_app: { url: url.href } }];
        if (variant.stock === 0 && permissions.includes("products"))
          buttons.push({
            text: "Скрыть товар",
            callback_data: saveAction(
              storage,
              bot.id,
              recipient,
              "seller",
              "hide",
              event.product_id ?? "",
              variant.stockRevision,
              { variantId: event.variant_id },
              now,
            ),
          });
        body = {
          text: `${context.name}\n${variant.stock === 0 ? "Закончился" : "Заканчивается"}: ${variant.name} · ${event.variant}${variant.stock ? `, осталось ${variant.stock} шт.` : "\nСкрыть товар — убрать все его фасовки с витрины"}`,
          reply_markup: { inline_keyboard: [buttons] },
          sound: true,
          revision: event.revision,
        };
      }
    } else {
      const rendered = [];
      for (const candidate of accepted) {
        const actor = candidate.actor
          ? await env.PLATFORM.withSession("first-primary")
              .prepare(
                "SELECT COALESCE(m.display_name,s.owner_name,'Сотрудник') AS name FROM memberships m JOIN shops s ON s.id=m.shop_id WHERE m.account_id=? AND m.shop_id=? AND m.revoked_at IS NULL",
              )
              .bind(candidate.actor, shop)
              .first<string>("name")
          : null;
        const card = orderCard(storage, context, candidate, recipient, bot.id, permissions, now, actor ?? undefined);
        if (card) rendered.push({ card, event: candidate });
      }
      const last = rendered.at(-1);
      body = last?.card;
      if (last) event = last.event;
      if (body) {
        body.sound = rendered.some((r) => r.card.sound);
        const returns = rendered
          .map((r) => r.card.text.split("\n").find((line) => line.startsWith("Вернули ")))
          .filter((x): x is string => !!x && !body?.text.includes(x));
        body.text = [body.text, ...returns].join("\n");
      }
    }
  } catch (error) {
    console.warn("Не удалось подтвердить доставку уведомления о заказе", {
      errorClass: error instanceof Error ? error.constructor.name : typeof error,
    });
  }
  return { event, body, permissions };
}
