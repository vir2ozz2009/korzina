import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
import { assertCompatibleMigrations, compareMigrationRevisions } from "./release-migrations";

const oldSha = "46f5288d0324f1676aa306a17fb2348aa6af39d1";
const candidateSha = "2e114dcc8078054ae8d3246ecee61f459f513f15";
const directory = "server/shop/migrations/";
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" });
const files = Object.fromEntries(
  git("ls-tree", "-r", "--name-only", candidateSha, directory)
    .trim()
    .split("\n")
    .filter((path) => path.endsWith(".sql"))
    .map((path) => [path.slice(directory.length), git("show", `${candidateSha}:${path}`)]),
);
const name = "0057_seller_product_order.sql";
const previous = Object.fromEntries(Object.entries(files).filter(([path]) => path !== name));
const context = { kind: "shop" as const, candidateSha };

it("permits the accepted product-order migration at the exact Prod and candidate revisions", () => {
  expect(() => compareMigrationRevisions(oldSha, candidateSha, process.cwd())).not.toThrow();
});

it("keeps product-order permission bound to its bytes, filename, namespace and candidate", () => {
  expect(() => assertCompatibleMigrations(previous, files)).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, kind: "platform" })).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, candidateSha: "a".repeat(40) })).toThrow();
  for (const sql of [`${files[name]}\n`, `${files[name]}\nDELETE FROM orders;`])
    expect(() => assertCompatibleMigrations(previous, { ...files, [name]: sql }, context)).toThrow();
  expect(() => assertCompatibleMigrations(previous, { ...previous, "0057_other.sql": files[name] }, context)).toThrow();
  for (const sql of [
    "DELETE FROM orders;",
    "CREATE TRIGGER arbitrary AFTER INSERT ON products BEGIN DELETE FROM orders; END;",
  ])
    expect(() => assertCompatibleMigrations(previous, { ...files, "0058_bad.sql": sql }, context)).toThrow();
});
