import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classifyChanges } from "./ci-scope";

const check = readFileSync(".github/workflows/check.yml", "utf8");
const demo = readFileSync(".github/workflows/demo-smoke.yml", "utf8");
const gate = check.slice(check.lastIndexOf("        run: |\n") + "        run: |\n".length);
const cases = [
  ["docs", ["docs/TESTING.md"]],
  ["tooling", ["scripts/arch-rules.ts"]],
  ["sales", ["src/features/seller/ui/sales/SalesScreen.tsx"]],
  ["ui", ["e2e/promo-final.spec.ts"]],
  ["local", ["e2e/catalog.spec.ts"]],
  ["full", ["server/modules/orders/routes.ts"]],
] as const;

// Execute the actual final workflow gate, so unexpected skip/failure cannot turn green.
function runGate(env: Record<string, string>) {
  return spawnSync("bash", ["-e", "-c", gate], { env: { ...process.env, ...env } }).status;
}
function selected(workflow: string, job: string, scope: ReturnType<typeof classifyChanges>) {
  const condition = workflow.match(new RegExp(`^  ${job}:\\n    needs:.*\\n    if: (.*)$`, "m"))?.[1];
  expect(condition, job).toBeTruthy();
  const expression = condition?.replace(/needs\.scope\.outputs\.(\w+)/g, (_, key) => {
    const value = scope[key as keyof typeof scope];
    return JSON.stringify(Array.isArray(value) ? JSON.stringify(value) : String(value));
  });
  return Boolean(Function(`return (${expression})`)());
}

describe("CI workflow contract", () => {
  it("external Actions use a full commit SHA with a version comment", () => {
    const directory = ".github/workflows";
    for (const file of readdirSync(directory).filter((name) => /\.ya?ml$/.test(name))) {
      const workflow = readFileSync(`${directory}/${file}`, "utf8");
      for (const match of workflow.matchAll(/^\s*(?:-\s*)?uses:\s*(\S+)([^\n]*)$/gm)) {
        const [, action, comment] = match;
        if (action.startsWith("./")) continue;
        expect(action, `${file}: ${action}`).toMatch(/^[\w.-]+\/[\w./-]+@[a-f0-9]{40}$/);
        expect(comment.trim(), `${file}: ${action} version`).toMatch(/^# v\d+\.\d+\.\d+(?:-[\w.-]+)?$/);
      }
    }
  });
  it("task and Dependabot PRs select the same mandatory checks", () => {
    const guard = check.match(/^ {4}if: (.+)$/m)?.[1];
    expect(guard).toBeTruthy();
    const evaluate = (branch: string, draft: boolean) =>
      Function(
        "startsWith",
        `return (${guard
          ?.replaceAll("github.event.pull_request.draft", String(draft))
          .replaceAll("github.head_ref", JSON.stringify(branch))})`,
      )((value: string, prefix: string) => value.startsWith(prefix));
    for (const branch of ["task/SUPPLY-CHAIN", "dependabot/npm_and_yarn/npm-dependencies-123"]) {
      expect(evaluate(branch, false)).toBe(true);
      expect(evaluate(branch, true)).toBe(false);
    }
    expect(evaluate("unrelated/branch", false)).toBe(false);
  });
  it.each(cases)("%s: selected jobs and failure propagation", (_, paths) => {
    const scope = classifyChanges([...paths]);
    const runtime = scope.mode === "full" || scope.mode === "scoped";
    expect(selected(demo, "ready", scope)).toBe(runtime);
    expect(selected(demo, "browser", scope)).toBe(runtime);
    expect(selected(check, "fast", scope)).toBe(runtime);
    expect(selected(check, "vitest", scope)).toBe(runtime);
    expect(selected(check, "builds", scope)).toBe(scope.builds || scope.ui.length > 0);
    expect(selected(check, "local", scope)).toBe(scope.local);
    expect(selected(check, "ui", scope)).toBe(scope.ui.length > 0);
    const env: Record<string, string> = {
      MODE: scope.mode,
      SCOPE: "success",
      TOOLING: scope.mode === "tooling" ? "success" : "skipped",
      FAST: runtime ? "success" : "skipped",
      VITEST: runtime ? "success" : "skipped",
      BUILDS: scope.builds || scope.ui.length ? "success" : "skipped",
      RUN_BUILDS: String(scope.builds),
      PREVIEW: runtime ? "success" : "skipped",
      BROWSER: runtime ? "success" : "skipped",
      UI: scope.ui.length ? "success" : "skipped",
      UI_MATRIX: JSON.stringify(scope.ui),
      LOCAL: scope.local ? "success" : "skipped",
      RUN_LOCAL: String(scope.local),
    };
    expect(runGate(env)).toBe(0);
    for (const job of ["SCOPE", "TOOLING", "FAST", "VITEST", "BUILDS", "PREVIEW", "BROWSER", "UI", "LOCAL"]) {
      for (const result of ["success", "failure", "cancelled", "skipped"])
        if (result !== env[job]) expect(runGate({ ...env, [job]: result }), `${job}=${result}`).not.toBe(0);
    }
    expect(runGate({ ...env, MODE: "unknown" })).not.toBe(0);
  });
  it("scoped sales keeps build budgets without unrelated local scenarios", () => {
    const scope = classifyChanges(["src/features/seller/ui/sales/SalesScreen.tsx"]);
    expect(scope.builds).toBe(true);
    expect(scope.local).toBe(false);
    expect(scope.ui).toEqual([]);
    expect(scope.matrix[0].files).not.toContain("promo");
  });
  it("local scenario edits select only their file; deletions remain full", () => {
    const scope = classifyChanges(["e2e/catalog.spec.ts"]);
    expect(scope.builds).toBe(false);
    expect(new RegExp(scope.localFiles).test("e2e/catalog.spec.ts")).toBe(true);
    expect(new RegExp(scope.localFiles).test("e2e/seller-catalog.spec.ts")).toBe(false);
    expect(classifyChanges(["e2e/catalog.spec.ts"], true).mode).toBe("full");
  });
});

it("manual demo smoke uses the full release suite on main even for a docs-only revision", () => {
  expect(demo).toMatch(/^ {2}workflow_dispatch:/m);
  const scope = demo.slice(demo.indexOf("  scope:\n"), demo.indexOf("  ready:\n"));
  const guard = scope.match(/^ {4}if: (.+)$/m)?.[1];
  const mode = scope.match(/^ {6}mode: \$\{\{ (.+) \}\}$/m)?.[1];
  const stepGuard = scope.match(/ {6}- id: scope\n {8}if: (.+)/)?.[1];
  expect(guard).toBeTruthy();
  expect(mode).toBeTruthy();
  expect(stepGuard).toBeTruthy();
  const evaluate = (expression: string | undefined, event: string, ref: string, selectedMode: string) =>
    Function(
      `return (${expression
        ?.replaceAll("github.event_name", JSON.stringify(event))
        .replaceAll("github.ref", JSON.stringify(ref))
        .replaceAll("steps.scope.outputs.mode", JSON.stringify(selectedMode))})`,
    )();
  expect(evaluate(guard, "workflow_dispatch", "refs/heads/main", "docs")).toBe(true);
  expect(evaluate(guard, "workflow_dispatch", "refs/heads/task/other", "docs")).toBe(false);
  expect(evaluate(guard, "workflow_dispatch", "refs/tags/main", "docs")).toBe(false);
  expect(evaluate(mode, "workflow_dispatch", "refs/heads/main", "docs")).toBe("full");
  expect(evaluate(mode, "push", "refs/heads/main", "docs")).toBe("docs");
  expect(evaluate(mode, "push", "refs/heads/main", "scoped")).toBe("scoped");
  expect(evaluate(stepGuard, "workflow_dispatch", "refs/heads/main", "docs")).toBe(false);
  expect(evaluate(stepGuard, "push", "refs/heads/main", "docs")).toBe(true);
});

it("UI consumes the single emitted demo build and does not rebuild it", () => {
  const ui = check.slice(check.indexOf("  ui:\n"), check.indexOf("  local:\n"));
  expect(ui).toContain("needs: [scope, builds]");
  expect(ui).toContain("actions/download-artifact@");
  expect(ui).toContain("path: .cloudflare/output/");
  expect(ui).not.toContain("run: npm run build");
  expect(check).toContain("node scripts/check-asset-guard.ts");
});
