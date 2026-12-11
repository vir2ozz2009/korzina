import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { broadcastInput } from "../../../src/shared/contracts/broadcasts";
import { ApiError } from "../../../src/shared/errors";
import { authBodyLimit, authCommand, validationFailure } from "../../auth/request";
import { readSeller, type Seller } from "../../auth/roles";
import { telegramApi } from "../../auth/telegram-api";
import { digest } from "../../middleware/idempotency";
import { staffBot, staffBotToken } from "../../platform/team/bot";
import type { ShopEnv } from "../../shop/env";
import { documentImage } from "../catalog/images";
import { mediaJsonSql } from "../catalog/queries";
import { scheduleBroadcasts } from "./dispatch";
import { snapshotMessage, telegramBroadcast } from "./message";
import {
  activeBroadcast,
  broadcastAudience,
  broadcastHistory,
  requestBroadcastDeletion,
  startBroadcast,
} from "./service";

type BroadcastEnv = ShopEnv & { Variables: ShopEnv["Variables"] & { seller: Seller } };
export const broadcastRoutes = new Hono<BroadcastEnv>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    if (seller.role !== "owner" && !seller.permissions.includes("publish"))
      throw new ApiError("FORBIDDEN", "Недостаточно прав");
    c.set("seller", seller);
    await next();
  })
  .get("/", async (c) => {
    const bot = await staffBot(c.env.platform, c.env.shop.id);
    const key = c.req.header("Idempotency-Key");
    const started = key
      ? c.env.storage.sql
          .exec<{ id: string }>(
            "SELECT id FROM broadcasts WHERE actor=? AND request_key=?",
            c.get("seller").accountId,
            await digest(key),
          )
          .toArray()[0]?.id
      : undefined;
    return c.json({
      started,
      total: bot ? broadcastAudience(c.env.storage, bot.id) : 0,
      botUrl: bot ? `https://t.me/${bot.username}?start=staff_chat_${c.env.shop.id}` : null,
      active: activeBroadcast(c.env.storage),
      rows: broadcastHistory(c.env.storage),
    });
  })
  .get("/photos/:id", (c) => {
    const input = { title: "", text: "Фото", productId: null, photoId: c.req.param("id") };
    return c.json({ photo: snapshotMessage(c.env, c.get("seller"), input).photo ?? "" });
  })
  .get("/products", (c) => {
    const query = (c.req.query("query") ?? "").slice(0, 100);
    const productId = (c.req.query("id") ?? "").slice(0, 120);
    const products = c.env.storage.sql
      .exec<{ id: string; name: string; detail: string; photo: string | null }>(
        `SELECT p.id,p.name,
      COALESCE((SELECT name FROM variants WHERE product_id=p.id AND visible=1 ORDER BY position,id LIMIT 1),'') || CASE WHEN EXISTS(SELECT 1 FROM variants v WHERE v.product_id=p.id AND v.visible=1 AND (v.stock IS NULL OR v.stock>0)) THEN '' ELSE ' · Нет в наличии' END AS detail,
      (SELECT ${mediaJsonSql} FROM product_photos pp JOIN media m ON m.id=pp.media_id WHERE pp.product_id=p.id AND m.ready=1 AND m.status='attached' ORDER BY pp.position LIMIT 1) AS photo
      FROM products p JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id
      WHERE p.published=1 AND p.visible=1 AND c.visible=1 AND (b.id IS NULL OR b.visible=1)
      AND EXISTS(SELECT 1 FROM variants v WHERE v.product_id=p.id AND v.visible=1)
      AND (?='' OR p.id=?) AND (?='' OR instr(lower(p.name),lower(?))>0) ORDER BY p.name,p.id LIMIT 100`,
        productId,
        productId,
        query,
        query,
      )
      .toArray();
    return c.json({
      products: products.map(({ photo, ...p }) => ({
        ...p,
        image: documentImage(photo, c.env.shop.id, c.env.media.MEDIA_PUBLIC_URL),
      })),
    });
  })
  .post("/", authBodyLimit, authCommand, zValidator("json", broadcastInput, validationFailure), async (c) => {
    const bot = await staffBot(c.env.platform, c.env.shop.id);
    const result = startBroadcast(c.env, c.get("seller"), bot, c.req.valid("json"), c.get("command"));
    await scheduleBroadcasts(c.env.storage);
    return c.json(result);
  })
  .post("/test", authBodyLimit, authCommand, zValidator("json", broadcastInput, validationFailure), async (c) => {
    const bot = await staffBot(c.env.platform, c.env.shop.id);
    if (!bot) throw new ApiError("VALIDATION", "Бот магазина не подключён");
    const message = snapshotMessage(c.env, c.get("seller"), c.req.valid("json"));
    const chat = await c.env.platform
      .withSession("first-primary")
      .prepare(
        `SELECT a.telegram_id AS id FROM accounts a JOIN staff_bot_chats s ON s.account_id=a.id WHERE a.id=? AND s.shop_id=? AND s.bot=?`,
      )
      .bind(c.get("seller").accountId, c.env.shop.id, bot.id)
      .first<{ id: string }>();
    if (!chat?.id) throw new ApiError("VALIDATION", "Не удалось отправить. Откройте бота и попробуйте ещё раз");
    const token = await staffBotToken(bot, c.env.shop.id, c.env.secrets);
    if (!token) throw new ApiError("VALIDATION", "Бот магазина не подключён");
    // Claim before external IO, including test sends; a retry never duplicates an unknown send.
    const command = c.get("command"),
      scope = `broadcast-test:${c.get("seller").accountId}`;
    const previous = c.env.storage.sql
      .exec<{ fingerprint: string; response: string }>(
        "SELECT fingerprint,response FROM idempotency WHERE scope=? AND key=?",
        scope,
        command.key,
      )
      .toArray()[0];
    if (previous) {
      if (previous.fingerprint !== command.fingerprint)
        throw new ApiError("IDEMPOTENCY_CONFLICT", "Ключ уже использован");
      return c.json(JSON.parse(previous.response) as { ok: boolean });
    }
    c.env.storage.sql.exec(
      "INSERT INTO idempotency(scope,key,fingerprint,response,created_at) VALUES(?,?,?,?,?)",
      scope,
      command.key,
      command.fingerprint,
      '{"ok":false}',
      Date.now(),
    );
    const body = telegramBroadcast(message, chat.id);
    let ok = false;
    try {
      const result = (await telegramApi(token, body.method, body.body)) as { message_id?: number };
      ok = Number.isSafeInteger(result.message_id);
    } catch {
      /* A single product error; no transport details or automatic repeat. */
    }
    c.env.storage.sql.exec(
      "UPDATE idempotency SET response=? WHERE scope=? AND key=?",
      JSON.stringify({ ok }),
      scope,
      command.key,
    );
    return c.json({ ok });
  })
  .post("/:id/delete", authBodyLimit, authCommand, async (c) => {
    const result = requestBroadcastDeletion(c.env.storage, c.req.param("id"));
    await scheduleBroadcasts(c.env.storage);
    return c.json(result);
  });
