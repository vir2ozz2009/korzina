import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { assertRegularBuildTree } from "./release-build-verify";

it("rejects symlinks in uploaded build trees so the release runner cannot read outside the artifact", () => {
  const dir = mkdtempSync(join(tmpdir(), "release-build-"));
  try {
    mkdirSync(join(dir, "bundle"));
    writeFileSync(join(dir, "bundle", "index.js"), "export default {};");
    expect(() => assertRegularBuildTree(dir)).not.toThrow();
    symlinkSync("/etc/passwd", join(dir, "bundle", "escape"));
    expect(() => assertRegularBuildTree(dir)).toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
