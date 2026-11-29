import { defineConfig } from "@playwright/test";

const built = process.env.E2E_BUILT === "1";
const baseURL = process.env.E2E_BASE_URL || `http://127.0.0.1:${built ? 4173 : 5173}`;
const regressions = process.env.E2E_REGRESSIONS === "1";
export default defineConfig({
  testDir: "./e2e",
  ...(regressions ? { testMatch: "regressions/*.spec.ts", timeout: 30_000 } : { testIgnore: "**/regressions/**" }),
  workers: 1,
  ...(process.env.CI_BROWSER_REPORT === "1"
    ? { reporter: [["line"], ["./scripts/ci-browser-report.ts"]] as [string][] }
    : {}),
  retries: 0,
  use: {
    baseURL,
    browserName: "chromium",
    launchOptions: { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH },
    viewport: { width: 390, height: 844 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: built
          ? "npx vite preview --host 127.0.0.1 --port 4173 --strictPort"
          : "npm run dev -- --mode e2e --port 5173 --strictPort",
        url: `${baseURL}/api/health`,
        reuseExistingServer: false,
        timeout: 60_000,
      },
});
