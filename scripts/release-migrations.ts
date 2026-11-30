const filename = /^(\d{4})_[a-zA-Z0-9_-]+\.sql$/;
const identifier = '(?:[a-zA-Z_][a-zA-Z0-9_]*|`[a-zA-Z_][a-zA-Z0-9_]*`|"[a-zA-Z_][a-zA-Z0-9_]*")';
const createIndex = new RegExp(
  `^CREATE\\s+INDEX\\s+${identifier}\\s+ON\\s+${identifier}\\s*\\(\\s*${identifier}(?:\\s*,\\s*${identifier})*\\s*\\)$`,
  "i",
);
const createTable = new RegExp(`^CREATE\\s+TABLE\\s+${identifier}\\s*\\([\\s\\S]+\\)$`, "i");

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

export function assertCompatibleMigrations(previous: Record<string, string>, next: Record<string, string>): void {
  const previousFiles = Object.keys(previous);
  if (previousFiles.some((name) => !filename.test(name) || next[name] !== previous[name]))
    throw new Error("Существующие миграции изменены или удалены");
  const last = Math.max(-1, ...previousFiles.map((name) => Number(name.slice(0, 4))));
  const added = Object.keys(next)
    .filter((name) => !(name in previous))
    .sort();
  const seen = new Set<number>();
  for (const name of added) {
    const match = filename.exec(name);
    if (!match || Number(match[1]) <= last || seen.has(Number(match[1])))
      throw new Error(`Нарушен порядок миграций: ${name}`);
    seen.add(Number(match[1]));
    const source = next[name].replaceAll("--> statement-breakpoint", "");
    if (/--|\/\*|\*\/|['[\]]/.test(source)) throw new Error(`Неоднозначная миграция: ${name}`);
    const statements = source
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!statements.length) throw new Error(`Пустая миграция: ${name}`);
    for (const sql of statements) {
      if (createIndex.test(sql)) continue;
      if (createTable.test(sql) && !/\b(?:REFERENCES|FOREIGN|TRIGGER|SELECT)\b/i.test(sql)) continue;
      throw new Error(`Миграция не подтверждена как совместимая: ${name}`);
    }
  }
}

import { execFileSync } from "node:child_process";

export function compareMigrationRevisions(previous: string, next: string, cwd: string): void {
  if (!/^[a-f0-9]{40}$/.test(previous) || !/^[a-f0-9]{40}$/.test(next)) throw new Error("Нужны полные SHA миграций");
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  git("merge-base", "--is-ancestor", previous, next);
  for (const kind of ["shop", "platform"]) {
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
    assertCompatibleMigrations(a.files, b.files);
    assertCompatibleJournals(a.journal, b.journal, a.files, b.files);
  }
}
