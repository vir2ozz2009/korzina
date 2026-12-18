import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { connectStaffChat } from "../../platform/team/bot";
import { postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, catalogStub } from "../catalog/testing";
import {
  notificationFixture,
  notificationSecrets,
  notificationShop,
  telegramBuyer,
  telegramMock,
} from "./notification.testing";
import { sendWorkdayNotifications } from "./workday-notifications";

beforeAll(setupPlatform);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const flush = () =>
  runInDurableObject(catalogStub(), (_, { storage }) =>
    sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, Date.now()),
  );
async function fixture(permissions?: ("payments" | "orders")[]) {
  const f = await notificationFixture(),
    seller = await sellerFixture(notificationShop, permissions ? "employee" : "owner", permissions);
  if (permissions)
    await env.PLATFORM.prepare("UPDATE memberships SET team_role='custom' WHERE account_id=?")
      .bind(seller.accountId)
      .run();
  await env.PLATFORM.prepare("UPDATE accounts SET telegram_id=NULL WHERE telegram_id=?").bind(telegramBuyer).run();
  await env.PLATFORM.prepare("UPDATE seller_sessions SET shop_id=? WHERE account_id=?")
    .bind(notificationShop, seller.accountId)
    .run();
  await env.PLATFORM.prepare("UPDATE accounts SET telegram_id=? WHERE id=?")
    .bind(telegramBuyer, seller.accountId)
    .run();
  await connectStaffChat(env.PLATFORM, notificationShop, f.bot.id, telegramBuyer);
  const mock = telegramMock();
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    for (const recipient of [null, telegramBuyer])
      storage.sql.exec(
        "INSERT INTO workday_notice(id,kind,order_number,recipient,created_at,expires_at) VALUES(?,'new',?,?,?,?)",
        `initial:${recipient}`,
        f.number,
        recipient,
        Date.now(),
        Date.now() + 86400000,
      );
  });
  await flush();
  return { ...f, seller, mock };
}
it("D-NM-2-01: своё принятие и отклонение чека тихо исправляют только существующую карточку продавца", async () => {
  const f = await fixture();
  expect(f.mock.requests.filter((r) => r.method === "sendMessage")).toHaveLength(2);
  const transition = async (input: Record<string, unknown>, expectedRevision: number) => {
    const response = await postAuth(
      `/api/seller/orders/${f.number}/transition?store=lavka`,
      { ...input, expectedRevision },
      f.seller.headers,
    );
    expect(response.status).toBe(200);
    await flush();
  };
  await transition({ action: "accept" }, 0);
  const afterAccept = f.mock.requests.findLast((r) => String(r.body.text).includes("Новый чек на проверке"));
  expect(afterAccept?.method).toBe("editMessageText");
  expect(JSON.stringify(afterAccept?.body.reply_markup)).toContain("Проверить чек");
  const proof = await runInDurableObject(
    catalogStub(),
    (_, { storage }) =>
      storage.sql.exec<{ proof_media_id: string }>("SELECT proof_media_id FROM orders WHERE number=?", f.number).one()
        .proof_media_id,
  );
  await transition({ action: "rejectProof", proof, reason: "учебный чек" }, 1);
  const cards = await runInDurableObject(catalogStub(), (_, { storage }) =>
    storage.sql
      .exec<{ side: string; message_id: number; revision: number }>(
        "SELECT side,message_id,revision FROM notification_cards WHERE order_number=?",
        f.number,
      )
      .toArray(),
  );
  expect(cards).toHaveLength(2);
  const seller = cards.find((c) => c.side === "seller"),
    buyer = cards.find((c) => c.side === "buyer");
  if (!seller || !buyer) throw new Error("Missing separate order cards");
  expect(seller.message_id).not.toBe(buyer.message_id);
  expect(seller.revision).toBe(2);
  const updated = f.mock.requests.findLast((r) => r.body.message_id === seller.message_id);
  if (!updated) throw new Error("Missing seller update");
  expect(updated.method).toBe("editMessageText");
  expect(updated.body.text).not.toMatch(/🟡|Чек на проверке|ждёт принятия/);
  expect(updated.body.text).toContain("Не оплачен");
  expect(JSON.stringify(updated.body.reply_markup)).not.toMatch(/Проверить чек|Принять/);
  expect(
    f.mock.requests.filter((r) => r.method === "sendMessage" && String(r.body.text).includes("Принят ·")),
  ).toHaveLength(0);
  const count = f.mock.requests.length;
  await flush();
  expect(f.mock.requests).toHaveLength(count);
});
it.each(["revoked", "unknown", "failed"])(
  "D-NM-2-01: исторический исход %s — правка только пропущенного собственного действия",
  async (outcome) => {
    const f = await fixture();
    await runInDurableObject(catalogStub(), (_, { storage }) => {
      storage.sql.exec(
        "UPDATE orders SET status='accepted',payment_status='unpaid',version=1 WHERE number=?",
        f.number,
      );
      storage.sql.exec(
        "INSERT INTO workday_notice(id,kind,order_number,actor,revision,created_at,expires_at,expanded) VALUES('old-own','order.accept',?,?,1,?,?,1)",
        f.number,
        f.seller.accountId,
        Date.now(),
        Date.now() + 86400000,
      );
      storage.sql.exec(
        "INSERT INTO workday_notice_delivery(event,recipient,due_at,bot,outcome,reason) VALUES('old-own',?,?,?,?, 'Собственное действие')",
        telegramBuyer,
        Date.now(),
        f.bot.id,
        outcome,
      );
    });
    const count = f.mock.requests.length;
    await flush();
    const updates = f.mock.requests.slice(count);
    expect(updates.map((r) => r.method)).toEqual(outcome === "revoked" ? ["editMessageText"] : []);
    if (outcome === "revoked") {
      expect(updates[0].body.text).toContain("Принят ·");
      expect(updates[0].body.text).not.toContain("🟡");
    }
    await flush();
    expect(f.mock.requests.length).toBe(count + updates.length);
  },
);
it.each(["missing", "revoked", "429", "400", "lost"])(
  "D-NM-2-01: %s не создаёт автору новую карточку",
  async (condition) => {
    const f = await fixture();
    if (condition === "missing") await catalogSql("DELETE FROM notification_cards WHERE side='seller'");
    if (condition === "revoked")
      await env.PLATFORM.prepare("UPDATE memberships SET revoked_at=? WHERE account_id=?")
        .bind(Date.now(), f.seller.accountId)
        .run();
    await runInDurableObject(catalogStub(), (_, { storage }) => {
      storage.sql.exec("UPDATE orders SET status='accepted',version=1 WHERE number=?", f.number);
      storage.sql.exec(
        "INSERT INTO workday_notice(id,kind,order_number,actor,revision,created_at,expires_at) VALUES('own','order.accept',?,?,1,?,?)",
        f.number,
        f.seller.accountId,
        Date.now(),
        Date.now() + 86400000,
      );
    });
    const count = f.mock.requests.length;
    if (condition === "429")
      f.mock.fetch.mockImplementationOnce(async () =>
        Response.json({ ok: false, parameters: { retry_after: 1 } }, { status: 429 }),
      );
    if (condition === "400")
      f.mock.fetch.mockImplementationOnce(async () =>
        Response.json({ ok: false, description: "Bad Request: message to edit not found" }, { status: 400 }),
      );
    if (condition === "lost") f.mock.fetch.mockRejectedValueOnce(new TypeError("lost response"));
    await flush();
    // Backoff retry still must not use sendMessage; a missing card cannot become a send.
    if (condition === "429") {
      await catalogSql("DELETE FROM notification_cards WHERE side='seller'");
      await catalogSql("UPDATE workday_notice_delivery SET due_at=0 WHERE event='own'");
    }
    await flush();
    expect(f.mock.requests.slice(count).every((r) => r.method === "editMessageText")).toBe(true);
    if (["missing", "revoked"].includes(condition)) expect(f.mock.requests.length).toBe(count);
  },
);

it("D-NM-2-01: тихая правка payments-only скрывает адрес и состав, но сохраняет текущий чек доплаты", async () => {
  const f = await fixture(["payments"]);
  const count = f.mock.requests.length;
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    storage.sql.exec(
      "UPDATE orders SET status='accepted',payment_status='confirmed',version=1,fulfillment_state=? WHERE number=?",
      JSON.stringify({ topUp: { id: "due", status: "pending_review", proof: "topup" } }),
      f.number,
    );
    // The pending top-up is already known; isolate the author's update from its independent receipt delivery.
    storage.sql.exec("DELETE FROM workday_notice WHERE kind='receipt'");
    storage.sql.exec(
      "INSERT INTO workday_notice(id,kind,order_number,actor,revision,created_at,expires_at) VALUES('own-topup','order.confirmTransfer',?,?,1,?,?)",
      f.number,
      f.seller.accountId,
      Date.now(),
      Date.now() + 86400000,
    );
  });
  await flush();
  const update = f.mock.requests.slice(count);
  expect(update.map((r) => r.method)).toEqual(["editMessageText"]);
  expect(String(update[0].body.text).split("\n")).toHaveLength(4);
  expect(update[0].body.text).toContain("Чек на проверке");
  expect(JSON.stringify(update[0].body.reply_markup)).toContain("Проверить чек");
  await catalogSql("UPDATE orders SET fulfillment_state='{}',version=2 WHERE number=?", f.number);
  await catalogSql(
    "INSERT INTO workday_notice(id,kind,order_number,actor,revision,created_at,expires_at) VALUES('own-topup-done','order.confirmTransfer',?,?,2,?,?)",
    f.number,
    f.seller.accountId,
    Date.now(),
    Date.now() + 86400000,
  );
  await flush();
  const done = f.mock.requests.at(-1);
  expect(done?.method).toBe("editMessageText");
  expect(done?.body.text).toContain("Оплата подтверждена");
  expect(done?.body.text).not.toContain("🟡");
  expect(JSON.stringify(done?.body.reply_markup)).not.toContain("Проверить чек");
});
