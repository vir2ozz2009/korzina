import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    maxWorkers: 5,
    projects: [
      {
        test: {
          name: "unit",
          include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
          environment: "node",
          isolate: false,
        },
      },
      {
        test: {
          name: "screens",
          include: ["src/**/*.test.tsx"],
          environment: "happy-dom",
          testTimeout: 1800,
        },
      },
      {
        plugins: [cloudflareTest({ config: true, remoteBindings: false })],
        test: {
          name: "api",
          include: ["server/**/*.test.ts"],
          // Each file initializes isolated D1/DO databases. Bound concurrent
          // startup on CI runners without extending hook/test/job deadlines.
          maxWorkers: 2,
          // В CI Vitest идёт параллельно со сборками (check-parallel): запуск Workers-изоляции дольше 5 с.
          testTimeout: 15_000,
          // Bundle the dependencies used by each isolated Workers test file.
          deps: {
            optimizer: {
              ssr: {
                enabled: true,
                include: [
                  "@hono/zod-validator",
                  "drizzle-orm",
                  "drizzle-orm/durable-sqlite",
                  "drizzle-orm/durable-sqlite/migrator",
                  "drizzle-orm/sqlite-core",
                  "hono",
                  "hono/body-limit",
                  "hono/client",
                  "hono/factory",
                  "hono/http-exception",
                  "hono/route",
                  "zod",
                  "zod/mini",
                ],
              },
            },
          },
        },
      },
      {
        plugins: [
          cloudflareTest({
            config: true,
            main: "./scripts/l2-drill/repeat-worker.ts",
            remoteBindings: false,
            miniflare: { bindings: { APP_ENV: "l2-drill" } },
          }),
        ],
        test: { name: "l2-drill", include: ["scripts/l2-drill/repeat.integration.spec.ts"], testTimeout: 30_000 },
      },
      {
        plugins: [
          cloudflareTest({
            config: true,
            main: "./scripts/l1-drill/worker.ts",
            remoteBindings: false,
            miniflare: { bindings: { APP_ENV: "l1-drill", DRILL_TOKEN: "local-l1-token" } },
          }),
        ],
        test: { name: "l1-drill", include: ["scripts/l1-drill/worker.integration.spec.ts"], testTimeout: 30_000 },
      },
    ],
  },
});
