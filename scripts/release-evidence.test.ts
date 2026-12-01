import { expect, it } from "vitest";
import { assertDemoEvidence } from "./release-evidence";

const sha = "a".repeat(40);
const run = () => ({
  id: 123,
  head_sha: sha,
  head_branch: "main",
  event: "push",
  status: "completed",
  conclusion: "success",
  path: ".github/workflows/demo-smoke.yml",
});
const jobs = () =>
  ["scope", "ready", "browser (release, e2e/deployment.spec.ts$)"].map((name) => ({
    name,
    status: "completed",
    conclusion: "success",
  }));

it("accepts a successful demo run for precisely the candidate revision", () => {
  expect(() => assertDemoEvidence(sha, 123, run(), jobs())).not.toThrow();
  expect(() => assertDemoEvidence("b".repeat(40), 123, run(), jobs())).toThrow();
  expect(() => assertDemoEvidence(sha, 124, run(), jobs())).toThrow();
});

it("rejects skipped or incomplete smoke jobs and an unrelated workflow", () => {
  expect(() => assertDemoEvidence(sha, 123, run(), jobs().slice(0, 1))).toThrow();
  expect(() =>
    assertDemoEvidence(sha, 123, run(), [
      ...jobs(),
      { name: "browser (purchase)", status: "completed", conclusion: "failure" },
    ]),
  ).toThrow();
  expect(() => assertDemoEvidence(sha, 123, { ...run(), path: ".github/workflows/check.yml" }, jobs())).toThrow();
  expect(() => assertDemoEvidence(sha, 123, { ...run(), head_branch: "other" }, jobs())).toThrow();
});

const manualJobs = () => [
  ...jobs(),
  { name: "browser (purchase, e2e/purchase.spec.ts$)", status: "completed", conclusion: "success" },
];
it("accepts a manual main demo smoke only with the full release and purchase evidence", () => {
  const manual = { ...run(), event: "workflow_dispatch" };
  expect(() => assertDemoEvidence(sha, 123, manual, manualJobs())).not.toThrow();
  expect(() => assertDemoEvidence(sha, 123, manual, jobs())).toThrow();
  expect(() => assertDemoEvidence(sha, 123, { ...manual, head_branch: "task/other" }, manualJobs())).toThrow();
  expect(() => assertDemoEvidence("b".repeat(40), 123, manual, manualJobs())).toThrow();
  for (const conclusion of ["skipped", "failure", "cancelled"]) {
    for (const index of [0, 1, 2, 3]) {
      const invalid = manualJobs();
      invalid[index] = { ...invalid[index], conclusion };
      expect(() => assertDemoEvidence(sha, 123, manual, invalid)).toThrow();
    }
  }
  expect(() => assertDemoEvidence(sha, 123, { ...manual, event: "pull_request" }, manualJobs())).toThrow();
});
