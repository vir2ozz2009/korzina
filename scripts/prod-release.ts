import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { environmentResources, stableD1Ids } from "../server/platform/config.ts";
import { assertStableArtifact } from "./release-artifact.ts";
import { validateReleaseCheckout } from "./release-checkout.ts";

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
const args = process.argv.slice(2);
const sha = args[0] === "--sha" && args.length === 2 ? args[1] : "";
if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Использование: npm run release:prepare -- --sha <40-char SHA>");
const ids = stableD1Ids();
git("fetch", "origin", "main");
validateReleaseCheckout(sha, process.cwd());
execFileSync("npm", ["run", "build:prod"], { stdio: "inherit" });
execFileSync("node", ["scripts/check-bundle.ts", "--prod"], { stdio: "inherit" });
const artifact = JSON.parse(readFileSync(".cloudflare/output/v1/workers/default/worker.config.json", "utf8"));
assertStableArtifact(artifact, ids.platform, ids.restore);
mkdirSync(".cloudflare/release", { recursive: true });
writeFileSync(
  ".cloudflare/release/candidate.json",
  JSON.stringify(
    {
      sha,
      worker: "korzina-stable",
      resources: environmentResources(false, true),
      preparedAt: new Date().toISOString(),
      published: false,
    },
    null,
    2,
  ),
);
console.log(
  "Release candidate подготовлен. Миграции, секреты, домены и deploy НЕ выполнялись. Выпуск приостановлен решением Андрея.",
);
