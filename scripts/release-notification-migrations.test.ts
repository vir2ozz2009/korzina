import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
import { assertCompatibleMigrations, compareMigrationRevisions } from "./release-migrations";
import { notificationMigrationDigests, notificationRuntimeMatches } from "./release-notification-compatibility";

// 17а was released and approved at this immutable SHA. Later feature migrations
// must not acquire its legacy-runtime authorization merely by becoming HEAD.
const reviewedCandidate = "6252a1f3be751018df25d4fb9f8748c056f1417b";
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trimEnd();
const directory = "server/shop/migrations/";
const read = (path: string) => execFileSync("git", ["show", `${reviewedCandidate}:${path}`], { encoding: "utf8" });
const files = Object.fromEntries(
  git("ls-tree", "-r", "--name-only", reviewedCandidate, directory)
    .split("\n")
    .filter((path) => path.endsWith(".sql"))
    .map((path) => [path.slice(directory.length), read(path)]),
);
const previous = Object.fromEntries(Object.entries(files).filter(([name]) => name < "0051"));
const context = { kind: "shop" as const, candidateSha: "a".repeat(40), notificationRuntime: true };

it.each([
  "02b347c8ae8126adbb2196309439b84e794e998b",
  "2a2a38549f7f6e8114ac023fc1d3200befc77bc5",
  "8158432263d21f51e9021a7348e8f490539ba995",
])("blocks the unsafe immutable candidate %s", (sha) => {
  expect(() => compareMigrationRevisions("a27e25f5039ceea95ad6894a37fbf9250c22194c", sha, process.cwd())).toThrow();
});

it("permits only the reviewed complete migration set with its matching runtime", () => {
  expect(notificationRuntimeMatches(read)).toBe(true);
  expect(() => assertCompatibleMigrations(previous, files, context)).not.toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, notificationRuntime: false })).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, kind: "platform" })).toThrow();
  for (const name of Object.keys(notificationMigrationDigests)) {
    const without = { ...files };
    delete without[name];
    expect(() => assertCompatibleMigrations(previous, without, context)).toThrow();
    expect(() => assertCompatibleMigrations(previous, { ...files, [name]: `${files[name]}\n` }, context)).toThrow();
    const renamed = { ...without, [name.replace("notification", "other")]: files[name] };
    expect(() => assertCompatibleMigrations(previous, renamed, context)).toThrow();
  }
  expect(() =>
    assertCompatibleMigrations(previous, { ...files, "0055_bad.sql": "DELETE FROM orders;" }, context),
  ).toThrow();
});

it("refuses altered or missing runtime guards even when the migration files match", () => {
  const guarded: string[] = [];
  expect(
    notificationRuntimeMatches((file) => {
      guarded.push(file);
      return read(file);
    }),
  ).toBe(true);
  for (const path of guarded) {
    expect(notificationRuntimeMatches((file) => read(file) + (file === path ? "\n" : ""))).toBe(false);
    expect(
      notificationRuntimeMatches((file) => {
        if (file === path) throw new Error("missing");
        return read(file);
      }),
    ).toBe(false);
  }
});

it("checks the actual immutable candidate tree through the production comparison entrypoint", () => {
  expect(() =>
    compareMigrationRevisions("a27e25f5039ceea95ad6894a37fbf9250c22194c", reviewedCandidate, process.cwd()),
  ).not.toThrow();
});

it("does not extend the reviewed legacy release to the current feature candidate", () => {
  const sha = git("rev-parse", "HEAD");
  expect(
    notificationRuntimeMatches((path) => execFileSync("git", ["show", `${sha}:${path}`], { encoding: "utf8" })),
  ).toBe(false);
  expect(() => compareMigrationRevisions("a27e25f5039ceea95ad6894a37fbf9250c22194c", sha, process.cwd())).toThrow();
});
