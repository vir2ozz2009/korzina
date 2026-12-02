import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "asset-guard.probe.ts",
  retries: 0,
  timeout: 30_000,
  reporter: "json",
  captureGitInfo: { commit: false, diff: false },
  use: { launchOptions: { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } },
});
