import type { z } from "zod";
import type { applicationCreate, applicationOffer } from "../../../src/shared/contracts/made-to-order";
import type { ChatSend } from "../../../src/shared/contracts/order-chat";
import { ApiError } from "../../../src/shared/errors";
import type { CommandIdentity } from "../../middleware/idempotency";
import { executeCommand } from "../../shop/commands";
import type { ShopEnv } from "../../shop/env";
import { readProduct } from "../catalog/service";
import type { ChatActor } from "../order-chat/access";
import { application, applicationAvailable, requireApplicationOpen, requireApplicationRevision } from "./access";
import { applicationEvent, attachApplicationPhoto } from "./events";

type Shop = ShopEnv["Bindings"];
function available(env: Shop, product: string) {
  if (!applicationAvailable(env.storage, product, env.features.madeToOrder))
    throw new ApiError("STOCK_CHANGED", "Товар недоступен для заказа");
}
export function createApplication(
  env: Shop,
  actor: ChatActor,
  input: z.infer<typeof applicationCreate>,
  key: CommandIdentity,
) {
  if (actor.side !== "buyer") throw new ApiError("FORBIDDEN", "Нужен вход покупателя");
  return executeCommand(env.storage, env.db, `application-create:${actor.id}`, key, () => {
    const existing = env.storage.sql
      .exec<{ id: string }>(
        "SELECT id FROM applications WHERE customer=? AND product_id=? AND open=1",
        actor.id,
        input.productId,
      )
      .toArray()[0];
    if (existing) return { status: 200, body: existing };
    available(env, input.productId);
    const product = readProduct(env.storage, input.productId, env.shop.id, env.media.MEDIA_PUBLIC_URL);
    const id = crypto.randomUUID();
    env.storage.sql.exec(
      `INSERT INTO applications(id,customer,product_id,name,image,currency,last_at,customer_name,initial_text)
       VALUES(?,?,?,?,?,?,?,(SELECT buyer_name FROM carts WHERE customer=?),?)`,
      id,
      actor.id,
      product.id,
      product.name,
      JSON.stringify(product.images[0] ?? null),
      product.currency,
      Date.now(),
      actor.id,
      input.text,
    );
    attachApplicationPhoto(env.storage, actor, input.mediaId);
    applicationEvent(env.storage, id, actor, "message", {
      text: input.text,
      ...(input.mediaId && { mediaId: input.mediaId }),
    });
    return { status: 201, body: { id } };
  }).body;
}
export function sendApplication(env: Shop, actor: ChatActor, id: string, input: ChatSend, key: CommandIdentity) {
  application(env.storage, actor, id);
  return executeCommand(env.storage, env.db, `application-send:${actor.side}:${actor.id}:${id}`, key, () => {
    requireApplicationOpen(application(env.storage, actor, id));
    if ((!input.text && !input.mediaId) || Array.from(input.text ?? "").length > 1000)
      throw new ApiError("MESSAGE_LIMIT", "Напишите сообщение до 1000 символов");
    const now = Date.now();
    if (
      env.storage.sql
        .exec(
          `SELECT 1 FROM application_events WHERE application_id=? AND actor=? AND kind='message' AND created_at>?
       ORDER BY created_at DESC LIMIT 1 OFFSET 9`,
          id,
          actor.id,
          now - 60_000,
        )
        .toArray().length
    )
      throw new ApiError("MESSAGE_LIMIT", "Слишком много сообщений. Попробуйте позже");
    attachApplicationPhoto(env.storage, actor, input.mediaId);
    const event = applicationEvent(env.storage, id, actor, "message", input, now);
    return { status: 200, body: { id: event } };
  }).body;
}
export function offerApplication(
  env: Shop,
  actor: ChatActor,
  id: string,
  input: z.infer<typeof applicationOffer>,
  key: CommandIdentity,
) {
  if (actor.side !== "seller") throw new ApiError("FORBIDDEN", "Недостаточно прав");
  application(env.storage, actor, id);
  return executeCommand(env.storage, env.db, `application-offer:${actor.id}:${id}`, key, () => {
    const row = application(env.storage, actor, id);
    requireApplicationOpen(row);
    requireApplicationRevision(row, input.expectedRevision);
    available(env, row.productId);
    const offer = {
      id: crypto.randomUUID(),
      amountMinor: input.amountMinor,
      description: input.description,
      createdAt: Date.now(),
      usedOrder: null,
    };
    env.storage.sql.exec(
      "INSERT INTO application_offers(id,application_id,amount_minor,description,created_at) VALUES(?,?,?,?,?)",
      offer.id,
      id,
      offer.amountMinor,
      offer.description,
      offer.createdAt,
    );
    env.storage.sql.exec("UPDATE applications SET offer_id=? WHERE id=?", offer.id, id);
    applicationEvent(env.storage, id, actor, "offer", { offer });
    return { status: 200, body: offer };
  }).body;
}
export function closeApplication(env: Shop, actor: ChatActor, id: string, revision: number, key: CommandIdentity) {
  application(env.storage, actor, id);
  return executeCommand(env.storage, env.db, `application-close:${actor.side}:${actor.id}:${id}`, key, () => {
    const row = application(env.storage, actor, id);
    requireApplicationRevision(row, revision);
    if (row.open) {
      env.storage.sql.exec("UPDATE applications SET open=0,offer_id=NULL WHERE id=?", id);
      applicationEvent(env.storage, id, actor, "closed", {});
    }
    return { status: 200, body: { id, order: row.currentOrder } };
  }).body;
}
