import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { assertEmptyBootstrapResources, assertNoBootstrapData, BootstrapIntent } from "./release-bootstrap";

it("allows a first deployment only to fresh named databases and empty buckets", () => {
  const tables = [{ name: "_cf_KV" }, { name: "sqlite_sequence" }];
  expect(() => assertEmptyBootstrapResources(tables, tables, [[], [], [], []])).not.toThrow();
  expect(() => assertEmptyBootstrapResources([...tables, { name: "shops" }], tables, [[], [], [], []])).toThrow();
  expect(() => assertEmptyBootstrapResources(tables, tables, [[{ key: "existing" }], [], [], []])).toThrow();
  expect(() => assertEmptyBootstrapResources(tables, tables, [[], [], []])).toThrow();
});

it("resumes only the same approved initial revision and smoke run", async () => {
  const db = new DatabaseSync(":memory:");
  const intent = new BootstrapIntent(async (sql, params = []) => db.prepare(sql).all(...params));
  const sha = "a".repeat(40);
  await intent.create(sha, "42");
  await intent.create(sha, "42");
  await expect(intent.create("b".repeat(40), "42")).rejects.toThrow();
  await expect(intent.create(sha, "43")).rejects.toThrow();
  db.exec("CREATE TABLE shops (id TEXT)");
  await expect(
    assertNoBootstrapData(async (sql, params = []) => db.prepare(sql).all(...params)),
  ).resolves.toBeUndefined();
  db.exec("INSERT INTO shops VALUES ('customer-shop')");
  await expect(assertNoBootstrapData(async (sql, params = []) => db.prepare(sql).all(...params))).rejects.toThrow();
  db.close();
});
