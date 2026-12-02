import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

for (const manual of ["0", "1"]) {
  const result = spawnSync(
    process.execPath,
    ["node_modules/@playwright/test/cli.js", "test", "--config", "scripts/fixtures/asset-guard.config.ts"],
    {
      env: { ...process.env, ASSET_GUARD_MANUAL: manual },
      encoding: "utf8",
      timeout: 15_000,
    },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /ИНФРАСТРУКТУРА: ассет не опубликован/);
  assert.doesNotMatch(result.stdout, /TimeoutError/);
  const report = JSON.parse(result.stdout);
  assert.equal(report.stats.unexpected, 1);
  assert(report.stats.duration < 10_000);
}
console.log("HTML/JS guard: immediate failure in default and manual contexts");
