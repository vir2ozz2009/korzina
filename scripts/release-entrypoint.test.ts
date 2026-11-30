import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

it("runs the actual release CLI on Node and refuses local invocation before any credentials or network", () => {
  const result = spawnSync(process.execPath, ["scripts/release-live.ts", "initialize", "a".repeat(40), "42"], {
    encoding: "utf8",
    env: { PATH: process.env.PATH },
  });
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain("Выпуск разрешён только из штатного workflow main");
  expect(result.stderr).not.toContain("ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX");
});
