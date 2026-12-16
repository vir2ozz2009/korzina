import { ApiError } from "../../../src/shared/errors";
import { digest, newToken } from "../../auth/tokens";
import type { ShopEnv } from "../../shop/env";
import { readCustomer } from "../auth/service";
import { buyerEvent, type Notice, rowFor } from "../seller-orders/notification-card";

type Shop = ShopEnv["Bindings"];
type Subscription = { subject: string; session: string; favoriteFlags?: string };
const liveTag = "buyer-orders";
const accountTag = (subject: string) => `buyer-orders:${subject}`;

export async function buyerLiveTicket(env: Shop, request: Request) {
  const session = await readCustomer(env.db, request, env.shop.id);
  if (!session) throw new ApiError("UNAUTHORIZED", "Войдите в магазин");
  const ticket = newToken();
  env.storage.sql.exec("DELETE FROM seller_live_tickets WHERE expires_at<=?", Date.now());
  env.storage.sql.exec(
    "INSERT INTO seller_live_tickets(ticket,session_hash,expires_at) VALUES(?,?,?)",
    await digest(`buyer:${ticket}`),
    session.sessionId,
    Date.now() + 30_000,
  );
  return { ticket };
}

export async function upgradeBuyerOrders(env: Shop, request: Request) {
  const url = new URL(request.url);
  const ticket = url.searchParams.get("ticket");
  if (
    !ticket ||
    request.headers.get("Upgrade")?.toLowerCase() !== "websocket" ||
    request.headers.get("Origin") !== url.origin
  )
    throw new ApiError("FORBIDDEN", "Подключение недоступно");
  const account = env.storage.sql
    .exec<Subscription>(
      `DELETE FROM seller_live_tickets WHERE ticket=? AND expires_at>?
      AND EXISTS(SELECT 1 FROM sessions WHERE token_hash=session_hash AND expires_at>?)
      RETURNING session_hash AS session, (SELECT subject FROM sessions WHERE token_hash=session_hash) AS subject`,
      await digest(`buyer:${ticket}`),
      Date.now(),
      Date.now(),
    )
    .toArray()[0];
  if (!account) throw new ApiError("UNAUTHORIZED", "Подключение истекло");
  const { 0: client, 1: socket } = new WebSocketPair();
  const tag = accountTag(account.subject);
  env.object.acceptWebSocket(socket, [liveTag, tag]);
  socket.serializeAttachment({
    ...account,
    favoriteFlags: favoriteFlags(env.features.favoriteProduct, env.favoriteProductReset),
  });
  socket.send(JSON.stringify({ topic: "orders" }));
  return new Response(null, { status: 101, webSocket: client });
}

export function signalBuyerOrders(ctx: DurableObjectState, number: number, deferred?: { id: string; text: string }) {
  if (!ctx.getWebSockets(liveTag).length) return;
  const row = ctx.storage.sql
    .exec<{ customer: string; version: number }>("SELECT customer,version FROM orders WHERE number=?", number)
    .toArray()[0];
  if (!row) return;
  for (const socket of ctx.getWebSockets(accountTag(row.customer))) {
    if (socket.readyState !== WebSocket.OPEN) continue;
    const { session, subject } = socket.deserializeAttachment() as Subscription;
    const [allowed] = ctx.storage.sql
      .exec("SELECT 1 FROM sessions WHERE token_hash=? AND subject=? AND expires_at>?", session, subject, Date.now())
      .toArray();
    if (!allowed) socket.close(1008, "Access expired");
    else {
      const order = rowFor(ctx.storage, number);
      const source = ctx.storage.sql
        .exec<{ id: number; event: string; actor: string; created_at: number }>(
          "SELECT id,event,actor,created_at FROM buyer_order_events WHERE order_number=? AND event NOT LIKE 'chat.%' AND created_at>? ORDER BY id DESC LIMIT 1",
          number,
          Date.now() - 30_000,
        )
        .toArray()[0];
      const notice: Notice | undefined = source
        ? {
            id: `live:${source.id}`,
            kind: source.event,
            actor: source.actor,
            created_at: source.created_at,
            source_event: source.id,
            order_number: number,
            revision: row.version,
            recipient: row.customer,
            product: null,
            variant: null,
            remaining: null,
            product_id: null,
            variant_id: null,
            due_at: 0,
            expires_at: source.created_at + 86400000,
            amount: 0,
            currency: "",
          }
        : undefined;
      let notification: ReturnType<typeof buyerEvent>;
      try {
        notification = notice && order ? buyerEvent(ctx.storage, notice, order, Date.now()) : undefined;
      } catch {
        // Notification formatting cannot turn a committed order command into an HTTP failure.
      }
      socket.send(
        JSON.stringify({
          topic: "orders",
          id: number,
          cursor: row.version,
          ...(deferred
            ? { notification: deferred.text, notificationId: deferred.id }
            : notification?.sound
              ? { notification: notification.title, notificationId: notice?.id }
              : {}),
        }),
      );
    }
  }
}

// This signal carries no customer data or price. Clients reread through normal authorization.
export function signalBuyerPricing(
  ctx: DurableObjectState,
  customer?: string | null,
  topic: "pricing" | "catalog" = "pricing",
) {
  for (const socket of ctx.getWebSockets(customer ? accountTag(customer) : liveTag))
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ topic }));
}

export function favoriteFlags(enabled: boolean, reset = 0) {
  return JSON.stringify([enabled, reset]);
}

export function signalChangedFavoriteFlags(ctx: DurableObjectState, flags: string) {
  for (const socket of ctx.getWebSockets(liveTag)) {
    if (socket.readyState !== WebSocket.OPEN) continue;
    const prior = socket.deserializeAttachment() as Subscription;
    if (prior.favoriteFlags === flags) continue;
    socket.serializeAttachment({ ...prior, favoriteFlags: flags });
    socket.send(JSON.stringify({ topic: "pricing" }));
  }
}
