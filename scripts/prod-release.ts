import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { environmentResources, stableD1Ids } from "../server/platform/config.ts";
import { assertStableArtifact } from "./release-artifact.ts";
import { validateReleaseCheckout } from "./release-checkout.ts";
import { assertDemoEvidence } from "./release-evidence.ts";

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
const args = process.argv.slice(2);
const sha = args[0] === "--sha" && args[2] === "--demo-run" && args.length === 4 ? args[1] : "";
const demoRunId = Number(args[3]);
if (!/^[a-f0-9]{40}$/.test(sha) || !/^[1-9]\d*$/.test(args[3] ?? "") || !Number.isSafeInteger(demoRunId))
  throw new Error("Использование: npm run release:prepare -- --sha <40-char SHA> --demo-run <GitHub run ID>");
const ids = stableD1Ids();
git("fetch", "origin", "main");
validateReleaseCheckout(sha, process.cwd());
const api = (path: string) => JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8" }));
const run = api(`repos/vir2ozz2009/korzina/actions/runs/${demoRunId}`);
if (!Number.isSafeInteger(run.run_attempt) || run.run_attempt < 1) throw new Error("Неизвестная попытка Demo smoke");
const result = api(`repos/vir2ozz2009/korzina/actions/runs/${demoRunId}/attempts/${run.run_attempt}/jobs?per_page=100`);
if (!Array.isArray(result.jobs) || result.total_count !== result.jobs.length)
  throw new Error("Неполный список заданий Demo smoke");
assertDemoEvidence(sha, demoRunId, run, result.jobs);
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
      demoRunId,
      demoRunAttempt: run.run_attempt,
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
