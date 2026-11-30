import { execFileSync } from "node:child_process";
import { assertDemoEvidence } from "./release-evidence.ts";
import { assertApprovalReview, assertReleasePolicy, assertReleaseRun } from "./release-policy.ts";

const repo = "vir2ozz2009/korzina";
const gh = (path: string): unknown =>
  JSON.parse(execFileSync("gh", ["api", `repos/${repo}/${path}`], { encoding: "utf8" }));
export type AuthorizationDeps = {
  env: Record<string, string | undefined>;
  api: (path: string) => unknown;
  git: (args: string[]) => string;
};
const defaultDeps: AuthorizationDeps = {
  env: process.env,
  api: gh,
  git: (args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(),
};
export function authorizeRelease(
  operation: string,
  sha: string,
  demoRun: string,
  targetSha: string,
  approved: boolean,
  deps: AuthorizationDeps = defaultDeps,
): void {
  const { env, api, git } = deps;
  if (
    env.GITHUB_REPOSITORY !== repo ||
    env.GITHUB_REF !== "refs/heads/main" ||
    env.GITHUB_EVENT_NAME !== "workflow_dispatch"
  )
    throw new Error("Выпуск разрешён только из штатного workflow main");
  if (!["promote", "rollback", "bootstrap", "initialize", "reconcile"].includes(operation))
    throw new Error("Неизвестная операция выпуска");
  const githubRun = env.GITHUB_RUN_ID ?? "";
  const workflowSha = env.GITHUB_SHA ?? "";
  if (!/^[1-9]\d*$/.test(githubRun) || env.GITHUB_RUN_ATTEMPT !== "1")
    throw new Error("Нужен новый запуск выпуска без повторного использования одобрения");
  const checkedOut = git(["rev-parse", "HEAD"]);
  if (checkedOut !== workflowSha || git(["status", "--porcelain"]))
    throw new Error("Код workflow изменён или не соответствует запуску");
  assertReleaseRun(
    api(`actions/runs/${githubRun}`),
    Number(githubRun),
    workflowSha,
    operation,
    sha,
    demoRun,
    targetSha,
  );
  const reviewerId = Number(env.STABLE_APPROVER_ID);
  const policy = api("environments/stable-release");
  const branches = api("environments/stable-release/deployment-branch-policies?per_page=100") as {
    total_count?: number;
    branch_policies?: unknown[];
  };
  if (!Array.isArray(branches.branch_policies) || branches.total_count !== branches.branch_policies.length)
    throw new Error("Неполные правила веток");
  assertReleasePolicy(policy, branches.branch_policies, reviewerId);
  if (!["rollback", "reconcile"].includes(operation)) {
    const runId = Number(demoRun);
    if (!/^[a-f0-9]{40}$/.test(sha) || !/^[1-9]\d*$/.test(demoRun) || !Number.isSafeInteger(runId) || targetSha)
      throw new Error("Неверный кандидат");
    const run = api(`actions/runs/${runId}`) as { run_attempt?: number };
    if (!Number.isSafeInteger(run.run_attempt) || (run.run_attempt ?? 0) < 1) throw new Error("Нет попытки demo smoke");
    const jobs = api(`actions/runs/${runId}/attempts/${run.run_attempt}/jobs?per_page=100`) as {
      total_count?: number;
      jobs?: unknown[];
    };
    if (!Array.isArray(jobs.jobs) || jobs.total_count !== jobs.jobs.length)
      throw new Error("Неполный результат demo smoke");
    assertDemoEvidence(sha, runId, run, jobs.jobs);
    git(["merge-base", "--is-ancestor", sha, "origin/main"]);
  } else if (!/^[a-f0-9]{40}$/.test(sha) || !/^[a-f0-9]{40}$/.test(targetSha) || sha === targetSha || demoRun)
    throw new Error("Для возврата нужны исходная и предыдущая ревизии");
  if (approved) {
    assertApprovalReview(api(`actions/runs/${githubRun}/approvals`), reviewerId);
  }
}
if (import.meta.main)
  authorizeRelease(
    process.argv[2] ?? "",
    process.argv[3] ?? "",
    process.argv[4] ?? "",
    process.argv[5] ?? "",
    process.argv[6] === "--approved",
  );
