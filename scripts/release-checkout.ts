import { execFileSync } from "node:child_process";

export function validateReleaseCheckout(sha: string, cwd: string): void {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Нужен полный SHA ревизии");
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  if (git("rev-parse", "HEAD") !== sha || git("status", "--porcelain"))
    throw new Error("Нужен чистый checkout указанного SHA");
  try {
    git("merge-base", "--is-ancestor", sha, "origin/main");
  } catch {
    throw new Error("Release candidate должен принадлежать истории origin/main");
  }
}
