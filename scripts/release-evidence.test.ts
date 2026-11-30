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
