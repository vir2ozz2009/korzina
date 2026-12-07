import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { assertCompatibleMigrations, compareMigrationRevisions } from "./release-migrations";
import { notificationMigrationDigests, notificationRuntimeMatches } from "./release-notification-compatibility";

const directory = "server/shop/migrations/";
const files = Object.fromEntries(
  readdirSync(directory)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => [name, readFileSync(directory + name, "utf8")]),
);
const previous = Object.fromEntries(Object.entries(files).filter(([name]) => name < "0051"));
const context = { kind: "shop" as const, candidateSha: "a".repeat(40), notificationRuntime: true };
const read = (path: string) => readFileSync(path, "utf8");

it("keeps the original incompatible candidate blocked and permits the reviewed migration set only with its runtime", () => {
  expect(() =>
    compareMigrationRevisions(
      "a27e25f5039ceea95ad6894a37fbf9250c22194c",
      "02b347c8ae8126adbb2196309439b84e794e998b",
      process.cwd(),
    ),
  ).toThrow();
  expect(() =>
    compareMigrationRevisions(
      "a27e25f5039ceea95ad6894a37fbf9250c22194c",
      "2a2a38549f7f6e8114ac023fc1d3200befc77bc5",
      process.cwd(),
    ),
  ).toThrow();
  expect(() =>
    compareMigrationRevisions(
      "a27e25f5039ceea95ad6894a37fbf9250c22194c",
      "8158432263d21f51e9021a7348e8f490539ba995",
      process.cwd(),
    ),
  ).toThrow();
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
  const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  expect(() => compareMigrationRevisions("a27e25f5039ceea95ad6894a37fbf9250c22194c", sha, process.cwd())).not.toThrow();
});
