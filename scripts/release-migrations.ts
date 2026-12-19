import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { isBroadcastMigration, retainedBroadcastMigrations } from "./release-broadcast-compatibility.ts";
import { isAcceptedMtoMigration } from "./release-mto-compatibility.ts";
import { notificationMigrationDigests, notificationRuntimeMatches } from "./release-notification-compatibility.ts";
import { isAcceptedNotifyMinMigration } from "./release-notify-min-compatibility.ts";
import { isAcceptedProductOrderMigration } from "./release-product-order-compatibility.ts";
import { isR5Migration } from "./release-r5-compatibility.ts";
import { isAcceptedSellerTablesMigration } from "./release-seller-tables-compatibility.ts";
import { applyNewTableSql, migrationStatements } from "./release-sql.ts";

const filename = /^(\d{4})_[a-zA-Z0-9_-]+\.sql$/;
const identifier = '(?:[a-zA-Z_][a-zA-Z0-9_]*|`[a-zA-Z_][a-zA-Z0-9_]*`|"[a-zA-Z_][a-zA-Z0-9_]*")';
const createIndex = new RegExp(
  `^CREATE\\s+INDEX\\s+${identifier}\\s+ON\\s+${identifier}\\s*\\(\\s*${identifier}(?:\\s*,\\s*${identifier})*\\s*\\)$`,
  "i",
);
const createTable = new RegExp(`^CREATE\\s+TABLE\\s+(${identifier})\\s*\\([\\s\\S]+\\)$`, "i");
const createUniqueIndex = new RegExp(
  `^CREATE\\s+UNIQUE\\s+INDEX\\s+${identifier}\\s+ON\\s+(${identifier})\\s*\\(\\s*${identifier}(?:\\s*,\\s*${identifier})*\\s*\\)$`,
  "i",
);
const constant =
  "(?:[-+]?(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)(?:e[-+]?[0-9]+)?|NULL|TRUE|FALSE|'(?:[^']|'')*'|X'(?:[a-f0-9]{2})*')";
const addColumn = new RegExp(
  `^ALTER\\s+TABLE\\s+${identifier}\\s+ADD\\s+(?:COLUMN\\s+)?${identifier}\\s+(?:TEXT|INTEGER|REAL|BLOB|NUMERIC)(?:\\s+(NOT\\s+NULL))?(?:\\s+DEFAULT\\s+(${constant}))?(?:\\s+(NOT\\s+NULL))?$`,
  "i",
);
const tableName = (name: string) => name.replaceAll(/[`"]/g, "").toLowerCase();

type Journal = { version: string; dialect: string; entries: Array<{ idx: number; tag: string; when: number }> };
export function assertCompatibleJournals(
  previous: unknown,
  next: unknown,
  oldFiles: Record<string, string>,
  newFiles: Record<string, string>,
): void {
  const old = previous as Journal;
  const current = next as Journal;
  if (
    !old ||
    !current ||
    old.version !== current.version ||
    old.dialect !== current.dialect ||
    !Array.isArray(old.entries) ||
    !Array.isArray(current.entries) ||
    current.entries.length < old.entries.length ||
    old.entries.some((entry, i) => JSON.stringify(entry) !== JSON.stringify(current.entries[i]))
  )
    throw new Error("История журнала миграций изменена");
  for (const [journal, files] of [
    [old, oldFiles],
    [current, newFiles],
  ] as const) {
    if (
      journal.entries.length !== Object.keys(files).length ||
      journal.entries.some(
        (entry, i) =>
          entry.idx !== i ||
          typeof entry.tag !== "string" ||
          !Object.hasOwn(files, `${entry.tag}.sql`) ||
          !Number.isSafeInteger(entry.when) ||
          (i > 0 && journal.entries[i - 1].when >= entry.when),
      )
    )
      throw new Error("Журнал и файлы миграций не совпадают");
  }
}
type MigrationContext = { kind: "shop" | "platform"; candidateSha: string; notificationRuntime?: boolean };
// Reviewed regular-order triggers/index replacement; never authorize arbitrary DDL.
const regularCandidate = "7e059cfe523156ed9f6c947416fa48fd9aeebf81";
const regularShopDigests: Record<string, string> = {
  "0044_regular_orders.sql": "14627652f56a489a7880378ef3f6bbbc41899512bd3e16520378e3a61f5d9283",
  "0045_regular_order_index.sql": "1c12e6a73f501c6fa3583fdf004f487bb3f119b914c9cf9c4667019295cb7145",
};
// Materials references/triggers are safe only together with the old-Worker
// photo-retention guard. Authorize this exact pair, never generic trigger DDL.
// The workflow separately authorizes the immutable candidate and its Demo run.
const materialsShopDigests: Record<string, string> = {
  "0046_materials.sql": "c8e048df1b1e5e0bf6af1a63a7f77cc1e85d881bb1b2b5ea2ca974ea93527b0d",
  "0049_material_photo_retention.sql": "96d152bd69dc1b7cef3db24c41a27db5b8e08afdfd209196c4bf1d6b7c2c1c9b",
};
const favoriteCandidate = "6f43fdfb6e6ff295949a348b40fe1c2b38e6a79d";
const favoritePlatform = "0014_favorite_product_reset.sql";
const favoritePlatformDigest = "c9bb9e9152af5de00b5810ea9447f483f046cb33562ef42edeb4915a46c40bd1";
// Reviewed reviews schema/triggers for this SHA; arbitrary DDL keeps the normal guard.
const reviewsCandidate = "a27e25f5039ceea95ad6894a37fbf9250c22194c";
const reviewsShop = "0050_reviews.sql";
const reviewsShopDigest = "02535699356bc84c449cc8095519dd2a283c3686fe6f7fe1b59c64949f14a2d8";
const partialIndex = new RegExp(
  `^CREATE\\s+INDEX\\s+${identifier}\\s+ON\\s+(${identifier})\\s*\\([\\s\\S]+\\)\\s+WHERE\\s+[\\s\\S]+$`,
  "i",
);
export function assertCompatibleMigrations(
  previous: Record<string, string>,
  next: Record<string, string>,
  context?: MigrationContext,
): void {
  const previousFiles = Object.keys(previous);
  if (previousFiles.some((name) => !filename.test(name) || next[name] !== previous[name]))
    throw new Error("Существующие миграции изменены или удалены");
  const last = Math.max(-1, ...previousFiles.map((name) => Number(name.slice(0, 4))));
  const added = Object.keys(next)
    .filter((name) => !(name in previous))
    .sort();
  const seen = new Set<number>();
  const releaseTables = new Set<string>();
  const retainedBroadcasts = context?.kind === "shop" && retainedBroadcastMigrations(next);
  const retainedMaterials =
    context?.kind === "shop" &&
    Object.entries(materialsShopDigests).every(
      ([name, digest]) =>
        typeof next[name] === "string" && createHash("sha256").update(next[name]).digest("hex") === digest,
    );
  const compatibleNotifications =
    context?.kind === "shop" &&
    context.notificationRuntime &&
    Object.entries(notificationMigrationDigests).every(
      ([name, digest]) =>
        typeof next[name] === "string" && createHash("sha256").update(next[name]).digest("hex") === digest,
    );
  const db = new DatabaseSync(":memory:");
  try {
    for (const name of previousFiles.sort()) db.exec(previous[name]);
    for (const name of added) {
      const match = filename.exec(name);
      if (!match || Number(match[1]) <= last || seen.has(Number(match[1])))
        throw new Error(`Нарушен порядок миграций: ${name}`);
      seen.add(Number(match[1]));
      if (
        context?.kind === "platform" &&
        context.candidateSha === favoriteCandidate &&
        name === favoritePlatform &&
        createHash("sha256").update(next[name]).digest("hex") === favoritePlatformDigest
      ) {
        db.exec(next[name]);
        continue;
      }
      if (
        context?.kind === "shop" &&
        context.candidateSha === regularCandidate &&
        Object.hasOwn(regularShopDigests, name) &&
        createHash("sha256").update(next[name]).digest("hex") === regularShopDigests[name]
      ) {
        db.exec(next[name]);
        continue;
      }
      if (retainedMaterials && Object.hasOwn(materialsShopDigests, name)) {
        db.exec(next[name]);
        continue;
      }
      if (
        context?.kind === "shop" &&
        context.candidateSha === reviewsCandidate &&
        name === reviewsShop &&
        createHash("sha256").update(next[name]).digest("hex") === reviewsShopDigest
      ) {
        db.exec(next[name]);
        continue;
      }
      if (compatibleNotifications && Object.hasOwn(notificationMigrationDigests, name)) {
        db.exec(next[name]);
        continue;
      }
      if (
        isAcceptedProductOrderMigration(name, next[name], context) ||
        isR5Migration(name, next[name], context) ||
        isAcceptedMtoMigration(name, next[name], context) ||
        isAcceptedNotifyMinMigration(name, next[name], context) ||
        isAcceptedSellerTablesMigration(name, next[name], context)
      ) {
        db.exec(next[name]);
        continue;
      }
      if (retainedBroadcasts && isBroadcastMigration(name)) {
        db.exec(next[name]);
        continue;
      }
      const statements = migrationStatements(next[name]);
      if (!statements.length) throw new Error(`Пустая миграция: ${name}`);
      const migrationTables = new Set<string>();
      for (const sql of statements) {
        const column = addColumn.exec(sql);
        if (
          column &&
          !(column[1] && column[3]) &&
          (!(column[1] || column[3]) || (column[2] !== undefined && column[2].toUpperCase() !== "NULL"))
        ) {
          db.exec(sql);
          continue;
        }
        const table = createTable.exec(sql);
        if (table && !/['[\]]|\b(?:REFERENCES|FOREIGN|TRIGGER|SELECT)\b/i.test(sql)) {
          const name = tableName(table[1]);
          if (name.startsWith("sqlite_")) throw new Error("Системная таблица не разрешена");
          db.exec(sql);
          migrationTables.add(name);
          releaseTables.add(name);
          continue;
        }
        const unique = createUniqueIndex.exec(sql);
        if (createIndex.test(sql) || (unique && migrationTables.has(tableName(unique[1])))) {
          db.exec(sql);
          continue;
        }
        const partial = partialIndex.exec(sql);
        if (partial && releaseTables.has(tableName(partial[1]))) {
          applyNewTableSql(db, sql, releaseTables, true);
          continue;
        }
        try {
          applyNewTableSql(db, sql, releaseTables);
        } catch (cause) {
          throw new Error(`Миграция не подтверждена как совместимая: ${name}`, { cause });
        }
      }
    }
  } finally {
    db.close();
  }
}
export function compareMigrationRevisions(previous: string, next: string, cwd: string): void {
  if (!/^[a-f0-9]{40}$/.test(previous) || !/^[a-f0-9]{40}$/.test(next)) throw new Error("Нужны полные SHA миграций");
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  git("merge-base", "--is-ancestor", previous, next);
  for (const kind of ["shop", "platform"] as const) {
    const directory = `server/${kind}/migrations`;
    const load = (sha: string) => {
      const paths = git("ls-tree", "-z", "--name-only", sha, `${directory}/`).split("\0").filter(Boolean);
      const sql = paths.filter((path) => path.endsWith(".sql"));
      if (!sql.length) throw new Error(`Нет миграций: ${directory}`);
      return {
        files: Object.fromEntries(sql.map((path) => [path.slice(directory.length + 1), git("show", `${sha}:${path}`)])),
        journal: JSON.parse(git("show", `${sha}:${directory}/meta/_journal.json`)),
      };
    };
    const a = load(previous);
    const b = load(next);
    const notificationRuntime =
      kind === "shop" &&
      previous === "a27e25f5039ceea95ad6894a37fbf9250c22194c" &&
      !a.files["0051_order_notifications.sql"] &&
      !!b.files["0054_notification_retry_identity.sql"] &&
      notificationRuntimeMatches((path) => git("show", `${next}:${path}`));
    assertCompatibleMigrations(a.files, b.files, { kind, candidateSha: next, notificationRuntime });
    assertCompatibleJournals(a.journal, b.journal, a.files, b.files);
  }
}
