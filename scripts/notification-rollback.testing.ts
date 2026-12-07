import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { runInNewContext } from "node:vm";
import { ensureLegacyNotification } from "../server/modules/seller-orders/notification-compatibility";

const previousNotificationSha = "a27e25f5039ceea95ad6894a37fbf9250c22194c";
const gitNotificationFile = (path: string) =>
  execFileSync("git", ["show", `${previousNotificationSha}:${path}`], { encoding: "utf8" });

// Native change-count is sufficient only with the companion actual-Workers claim-contract tests.
function sqliteNotificationStorage(db: DatabaseSync) {
  let transaction = 0;
  return {
    sql: {
      exec(query: string, ...args: (string | number | null)[]) {
        const statement = db.prepare(query);
        const rows = statement.columns().length ? statement.all(...args) : [];
        const changes = statement.columns().length ? 0 : statement.run(...args).changes;
        return { toArray: () => rows, one: () => rows[0], rowsWritten: changes };
      },
    },
    transactionSync<T>(fn: () => T): T {
      const id = `fixture_${++transaction}`;
      db.exec(`SAVEPOINT ${id}`);
      try {
        const value = fn();
        db.exec(`RELEASE ${id}`);
        return value;
      } catch (error) {
        db.exec(`ROLLBACK TO ${id}; RELEASE ${id}`);
        throw error;
      }
    },
    getAlarm: async () => null,
    setAlarm: async (_time: number) => {},
  } as unknown as DurableObjectStorage;
}

// Run the immutable previous dispatchers and renderers, not rewritten versions of their SQL.
// Only Telegram/platform I/O and unrelated formatting/scheduling use synthetic fixtures.
function previousNotificationDispatcher(storage: DurableObjectStorage) {
  class RetryableTelegramError extends Error {
    retryable = true;
    retryAfterMs = 0;
    failure = { httpStatus: 429 };
    telegram = { description: "synthetic retry" };
  }
  const sent: { text: string; chat_id: string }[] = [];
  let failure: Error | undefined;
  const source = ["workday-notifications", "notifications"]
    .map((name) => gitNotificationFile(`server/modules/seller-orders/${name}.ts`))
    .map((source) => source.replace(/^import .*;\n/gm, "").replaceAll("export ", ""))
    .join("\n");
  const functions = runInNewContext(stripTypeScriptTypes(`${source}\n({sendOrderNotifications})`), {
    URL,
    console: { warn() {} },
    Date,
    notificationOrigin: () => "https://console.korzina.app",
    storefrontUrl: () => "https://fixture.korzina.app",
    staffBot: async () => ({ id: "fixture-bot" }),
    staffBotToken: async () => "fixture-token",
    staffRecipients: async (_db: unknown, _shop: string, _bot: string, recipient?: string) => [recipient ?? "456"],
    staffRecipientPermissions: async () => ["orders", "payments", "products"],
    telegramApi: async (_token: string, _method: string, body: { text: string; chat_id: string }) => {
      sent.push(body);
      if (failure) throw failure;
      return { message_id: sent.length };
    },
    TelegramRequestError: RetryableTelegramError,
    formatMinor: (amount: number, currency: string) => `${amount} ${currency}`,
    formatShopDay: () => "Завтра",
    unpackOrder: (row: { snapshot: string }) => JSON.parse(row.snapshot),
    scheduleRegular: async () => {},
    shopTimeZoneSql: "'UTC'",
    validRegularEvent: () => true,
    regularMessage: (_storage: unknown, event: { recipient: string }) => ({
      chat_id: event.recipient,
      text: "Регулярный заказ",
    }),
  }) as { sendOrderNotifications: (storage: DurableObjectStorage, env: unknown, now: number) => Promise<void> };
  const env = {
    APP_ENV: "production",
    PLATFORM: {
      withSession: () => ({
        prepare: (sql: string) => ({
          bind: () => ({ first: async () => (sql.includes("SELECT status") ? "active" : "fixture") }),
        }),
      }),
    },
  };
  return {
    sent,
    fail: (error: Error) => {
      failure = error;
    },
    retry: () => {
      failure = new RetryableTelegramError();
    },
    recover: () => {
      failure = undefined;
    },
    run: (now: number) => functions.sendOrderNotifications(storage, env, now),
  };
}

const directory = "server/shop/migrations/";
const previous = execFileSync("git", ["ls-tree", "-r", "--name-only", previousNotificationSha, directory], {
  encoding: "utf8",
})
  .trim()
  .split("\n")
  .filter((path) => path.endsWith(".sql"));
export const notificationRollbackNow = Date.now();
const now = notificationRollbackNow;
export function notificationRollbackFixture(compatible = true) {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON; PRAGMA recursive_triggers=ON;");
  for (const path of previous) db.exec(gitNotificationFile(path));
  db.prepare(
    "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES(?,?,'placed','unpaid',?)",
  ).run(
    "telegram:123",
    now,
    JSON.stringify({
      telegramLinked: true,
      currency: "RUB",
      totalMinor: 10000,
      time: { date: "2026-12-08", slotId: "09:00" },
      receiving: { mode: "pickup" },
      lines: [],
    }),
  );
  db.exec(
    "INSERT INTO settings VALUES('shop_id','fixture'); UPDATE settings SET value='1' WHERE key='seller_notification_watermark';",
  );
  for (const path of readdirSync(directory)
    .filter((path) => path.endsWith(".sql") && path >= "0051")
    .sort()) {
    if (!compatible && path >= "0052") continue;
    db.exec(readFileSync(directory + path, "utf8"));
  }
  const storage = sqliteNotificationStorage(db);
  return { db, storage, old: previousNotificationDispatcher(storage) };
}
export function queuedNotification(db: DatabaseSync, id: string, kind = "new", recipient: string | null = null) {
  db.prepare(
    "INSERT INTO workday_notice(id,kind,order_number,recipient,created_at,expires_at,expanded) VALUES(?,?,1,?,?,?,1)",
  ).run(id, kind, recipient, now, now + 86400000);
  db.prepare("INSERT INTO workday_notice_delivery(event,recipient,due_at) VALUES(?,?,?)").run(
    id,
    recipient ?? "456",
    now,
  );
  if (db.prepare("SELECT 1 FROM sqlite_schema WHERE name='notification_compat_insert'").get())
    ensureLegacyNotification(sqliteNotificationStorage(db), id, recipient ?? "456", now);
}
