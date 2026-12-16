import { expect, it } from "vitest";
import {
  mtoCandidateSha as candidateSha,
  mtoFilesNext as files,
  mtoFiles,
  mtoRollbackFixture,
  mtoTableSnapshots,
  mtoMigration as name,
  mtoPreviousSha as oldSha,
  mtoPrevious as previous,
} from "./mto-rollback.testing";
import { assertCompatibleMigrations, compareMigrationRevisions } from "./release-migrations";

const context = { kind: "shop" as const, candidateSha };
it("compares the exact Prod and accepted MTO revisions and both migration journals", () => {
  expect(Object.keys(files).filter((path) => !(path in previous))).toEqual([name]);
  expect(mtoFiles(candidateSha, "platform")).toEqual(mtoFiles(oldSha, "platform"));
  expect(() => compareMigrationRevisions(oldSha, candidateSha, process.cwd())).not.toThrow();
});

it("binds permission to the exact MTO bytes, namespace, filename and accepted SHA", () => {
  expect(() => assertCompatibleMigrations(previous, files, context)).not.toThrow();
  expect(() => assertCompatibleMigrations(previous, files)).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, kind: "platform" })).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, candidateSha: "a".repeat(40) })).toThrow();
  for (const sql of [`${files[name]}\n`, `${files[name]}\nDELETE FROM orders;`])
    expect(() => assertCompatibleMigrations(previous, { ...files, [name]: sql }, context)).toThrow();
  expect(() => assertCompatibleMigrations(previous, { ...previous, "0059_other.sql": files[name] }, context)).toThrow();
  const changedHistory = { ...files };
  // Pick an actual old filename: modified and removed history must still fail.
  const first = Object.keys(previous)[0];
  changedHistory[first] = `${previous[first]}\n`;
  expect(() => assertCompatibleMigrations(previous, changedHistory, context)).toThrow();
  const removed = { ...files };
  delete removed[first];
  expect(() => assertCompatibleMigrations(previous, removed, context)).toThrow();
  for (const sql of [
    "DELETE FROM orders;",
    "CREATE TRIGGER arbitrary AFTER INSERT ON products BEGIN DELETE FROM orders; END;",
  ])
    expect(() => assertCompatibleMigrations(previous, { ...files, "0060_bad.sql": sql }, context)).toThrow();
});

it("preserves every old table column and row, sessions, media, history and additive defaults", () => {
  const db = mtoRollbackFixture();
  try {
    const originals = mtoTableSnapshots(db);
    db.exec(files[name]);
    for (const table of originals) expect(db.prepare(table.sql).all()).toEqual(table.rows);
    expect(db.prepare("SELECT waiting_count,made_to_order,guide_minor FROM variants").get()).toEqual({
      waiting_count: 0,
      made_to_order: 0,
      guide_minor: null,
    });
    expect(db.prepare("SELECT COUNT(*) AS n FROM product_messages_outbox").get()).toEqual({ n: 0 });
    expect(() => db.exec("UPDATE variants SET guide_minor=0")).toThrow();
    expect(() => db.exec("INSERT INTO application_offers VALUES('x','missing',1,'test',1,NULL)")).toThrow();
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  } finally {
    db.close();
  }
});
