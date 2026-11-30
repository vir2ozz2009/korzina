import { expect, it } from "vitest";
import { type AuthorizationDeps, authorizeRelease } from "./release-authorize";

it("authorizes only an explicitly approved workflow run whose displayed candidate matches the demo evidence", () => {
  const sha = "a".repeat(40);
  const workflowSha = "b".repeat(40);
  const policy = {
    name: "stable-release",
    can_admins_bypass: false,
    deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
    protection_rules: [{ type: "required_reviewers", reviewers: [{ type: "User", reviewer: { id: 123 } }] }],
  };
  const run = {
    id: 55,
    path: ".github/workflows/stable-release.yml",
    event: "workflow_dispatch",
    head_branch: "main",
    head_sha: workflowSha,
    run_attempt: 1,
    display_title: `release:promote:${sha}:42:`,
  };
  const demo = {
    id: 42,
    head_sha: sha,
    head_branch: "main",
    event: "push",
    status: "completed",
    conclusion: "success",
    path: ".github/workflows/demo-smoke.yml",
    run_attempt: 1,
  };
  const jobs = ["scope", "ready", "browser (release, e2e/deployment.spec.ts$)"].map((name) => ({
    name,
    status: "completed",
    conclusion: "success",
  }));
  const api: Record<string, unknown> = {
    "environments/stable-release": policy,
    "environments/stable-release/deployment-branch-policies?per_page=100": {
      total_count: 1,
      branch_policies: [{ name: "main" }],
    },
    "actions/runs/55": run,
    "actions/runs/42": demo,
    "actions/runs/42/attempts/1/jobs?per_page=100": { total_count: 3, jobs },
    "actions/runs/55/approvals": [{ state: "approved", user: { id: 123 }, environments: [{ name: "stable-release" }] }],
  };
  const deps: AuthorizationDeps = {
    env: {
      GITHUB_REPOSITORY: "vir2ozz2009/korzina",
      GITHUB_REF: "refs/heads/main",
      GITHUB_EVENT_NAME: "workflow_dispatch",
      GITHUB_RUN_ID: "55",
      GITHUB_RUN_ATTEMPT: "1",
      GITHUB_SHA: workflowSha,
      STABLE_APPROVER_ID: "123",
    },
    api: (path) => api[path],
    git: (args) => (args[0] === "rev-parse" ? workflowSha : ""),
  };
  expect(() => authorizeRelease("promote", sha, "42", "", true, deps)).not.toThrow();
  expect(() => authorizeRelease("promote", "c".repeat(40), "42", "", true, deps)).toThrow();
  api["actions/runs/55/approvals"] = [];
  expect(() => authorizeRelease("promote", sha, "42", "", true, deps)).toThrow();
});
