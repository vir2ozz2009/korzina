import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { validateReleaseCheckout } from "./release-checkout";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
it("позволяет готовить прежнюю неизменённую ревизию main, но отвергает чужую или грязную", () => {
  const dir = mkdtempSync(join(tmpdir(), "release-checkout-"));
  dirs.push(dir);
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init", "-q");
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.invalid");
  writeFileSync(join(dir, "file"), "A");
  git("add", "file");
  git("commit", "-qm", "A");
  const a = git("rev-parse", "HEAD");
  writeFileSync(join(dir, "file"), "B");
  git("commit", "-qam", "B");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  git("checkout", "-q", "--detach", a);
  expect(() => validateReleaseCheckout(a, dir)).not.toThrow();
  writeFileSync(join(dir, "file"), "dirty");
  expect(() => validateReleaseCheckout(a, dir)).toThrow();
  git("checkout", "-q", "--", "file");
  git("commit", "--allow-empty", "-qm", "unmerged");
  const other = git("rev-parse", "HEAD");
  expect(() => validateReleaseCheckout(other, dir)).toThrow();
});
