import { expect, it } from "vitest";
import { assertApprovalReview, assertReleasePolicy, assertReleaseRun } from "./release-policy";

const policy = () => ({
  name: "stable-release",
  can_admins_bypass: false,
  deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
  protection_rules: [{ type: "required_reviewers", reviewers: [{ type: "User", reviewer: { id: 123 } }] }],
});
it("binds the approved workflow run and displayed inputs to the operation", () => {
  const sha = "a".repeat(40);
  const workflowSha = "b".repeat(40);
  const run = {
    id: 55,
    path: ".github/workflows/stable-release.yml",
    event: "workflow_dispatch",
    head_branch: "main",
    head_sha: workflowSha,
    run_attempt: 1,
    display_title: `release:promote:${sha}:42:`,
  };
  expect(() => assertReleaseRun(run, 55, workflowSha, "promote", sha, "42")).not.toThrow();
  expect(() =>
    assertReleaseRun({ ...run, path: ".github/workflows/other.yml" }, 55, workflowSha, "promote", sha, "42"),
  ).toThrow();
  expect(() => assertReleaseRun(run, 55, workflowSha, "promote", "c".repeat(40), "42")).toThrow();
  expect(() => assertReleaseRun({ ...run, run_attempt: 2 }, 55, workflowSha, "promote", sha, "42")).toThrow();
  expect(() => assertReleaseRun(run, 55, workflowSha, "promote", sha, "42", "b".repeat(40))).toThrow();
});

it("requires an actual approval of this run's stable environment by the designated reviewer", () => {
  const review = { state: "approved", user: { id: 123 }, environments: [{ name: "stable-release" }] };
  expect(() => assertApprovalReview([review], 123)).not.toThrow();
  expect(() => assertApprovalReview([], 123)).toThrow();
  expect(() => assertApprovalReview([{ ...review, state: "rejected" }], 123)).toThrow();
  expect(() => assertApprovalReview([review], 124)).toThrow();
  expect(() => assertApprovalReview([{ ...review, environments: [{ name: "other" }] }], 123)).toThrow();
});
const branches = [{ name: "main", type: "branch" }];
it("requires the designated reviewer and only main in the protected environment", () => {
  expect(() => assertReleasePolicy(policy(), branches, 123)).not.toThrow();
  expect(() => assertReleasePolicy(policy(), [{ name: "main" }], 123)).not.toThrow();
  expect(() => assertReleasePolicy(policy(), branches, 124)).toThrow();
  expect(() => assertReleasePolicy({ ...policy(), can_admins_bypass: true }, branches, 123)).toThrow();
  expect(() => assertReleasePolicy(policy(), [...branches, { name: "*", type: "branch" }], 123)).toThrow();
  const loose = policy();
  loose.protection_rules[0].reviewers.push({ type: "User", reviewer: { id: 999 } });
  expect(() => assertReleasePolicy(loose, branches, 123)).toThrow();
  expect(() => assertReleasePolicy(null, branches, 123)).toThrow();
});
