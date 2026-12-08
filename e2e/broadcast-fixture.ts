// Only the local E2E worker can call this fixture. All channels/receipts are synthetic.
export function prepareBroadcastFixture(storage: DurableObjectStorage, action: string) {
  const sql = storage.sql,
    now = Date.now();
  if (action === "finish") {
    storage.transactionSync(() => {
      sql.exec(
        "UPDATE broadcasts SET delivered=total WHERE id IN (SELECT id FROM workday_notice WHERE kind='broadcast')",
      );
      sql.exec(
        "UPDATE workday_notice_delivery SET outcome='sent' WHERE event IN (SELECT id FROM workday_notice WHERE kind='broadcast')",
      );
    });
    return;
  }
  if (action !== "setup") throw new Error("Invalid fixture action");
  storage.transactionSync(() => {
    for (let i = 0; i < 42; i++)
      sql.exec(
        "INSERT OR REPLACE INTO notification_channels(bot,customer,available) VALUES('93900',?,1)",
        `telegram:9900010${String(i).padStart(2, "0")}`,
      );
    sql.exec(
      "INSERT OR IGNORE INTO broadcasts(id,actor,fingerprint,message,bot,total,delivered,deleted,created_at,retire_at) VALUES('canvas-history','e2e-seller','fixture',?,'93900',42,38,0,?,?)",
      JSON.stringify({ title: "Овощная неделя", text: "Скидка 10 % на овощи", photoId: null, productId: null }),
      new Date("2026-12-08T03:30:00Z").getTime(),
      now + 86400000,
    );
    sql.exec(
      "INSERT OR IGNORE INTO broadcast_receipts(broadcast,chat,message_id,sent_at) VALUES('canvas-history','990001099',1,?)",
      now,
    );
  });
}
