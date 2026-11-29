import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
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
  it.each(cases)("%s: selected jobs and failure propagation", (_, paths) => {
    const scope = classifyChanges([...paths]);
    const runtime = scope.mode === "full" || scope.mode === "scoped";
    expect(selected(demo, "ready", scope)).toBe(runtime);
    expect(selected(demo, "browser", scope)).toBe(runtime);
    expect(selected(check, "local", scope)).toBe(scope.local);
    expect(selected(check, "ui", scope)).toBe(scope.ui.length > 0);
    const env: Record<string, string> = {
      MODE: scope.mode,
      SCOPE: "success",
      TOOLING: scope.mode === "tooling" ? "success" : "skipped",
      CODE: runtime ? "success" : "skipped",
      PREVIEW: runtime ? "success" : "skipped",
      BROWSER: runtime ? "success" : "skipped",
      UI: scope.ui.length ? "success" : "skipped",
      UI_MATRIX: JSON.stringify(scope.ui),
      LOCAL: scope.local ? "success" : "skipped",
      RUN_LOCAL: String(scope.local),
    };
    expect(runGate(env)).toBe(0);
    for (const job of ["SCOPE", "TOOLING", "CODE", "PREVIEW", "BROWSER", "UI", "LOCAL"]) {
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
