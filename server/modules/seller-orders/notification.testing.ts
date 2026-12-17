import { env } from "cloudflare:workers";
import { vi } from "vitest";
import { placeFixtureOrder, proof } from "../../testing/orders";
import { botFixtureKey, setShopBot } from "../../testing/shop-bot";
import { catalogSql } from "../catalog/testing";
export const notificationShop = "korzina-demo-lavka";
export const telegramBuyer = "990000033";
export const notificationSecrets = () => ({ ...env, ENCRYPTION_KEY: botFixtureKey });
export async function notificationFixture() {
  const bot = await setShopBot(env.PLATFORM, notificationShop, "93110");
  const customer = `telegram:${telegramBuyer}`,
    number = await placeFixtureOrder(customer, await proof(customer, "attached"));
  await catalogSql(
    "UPDATE orders SET snapshot=json_set(snapshot,'$.telegramLinked',json('true')) WHERE number=?",
    number,
  );
  await catalogSql("DELETE FROM workday_notice");
  await catalogSql("DELETE FROM notification_waits");
  await catalogSql("UPDATE settings SET value=0 WHERE key='notify_min_receipt_cursor'");
  await catalogSql("DELETE FROM notification_cards");
  return { bot, number, customer };
}
export function buyerNotice(storage: DurableObjectStorage, number: number, id: string, kind: string, now: number) {
  storage.sql.exec(
    "INSERT INTO workday_notice(id,kind,order_number,recipient,created_at,expires_at) VALUES(?,?,?, ?,?,?)",
    id,
    kind,
    number,
    telegramBuyer,
    now,
    now + 86_400_000,
  );
}
export function telegramMock() {
  const requests: { method: string; body: Record<string, unknown> }[] = [];
  let message = 0;
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async (url, init) => {
    const method = String(url).split("/").at(-1) ?? "";
    requests.push({ method, body: JSON.parse(String(init?.body)) });
    return Response.json({ ok: true, result: method === "sendMessage" ? { message_id: ++message } : true });
  });
  vi.stubGlobal("fetch", fetch);
  return { requests, fetch };
}
