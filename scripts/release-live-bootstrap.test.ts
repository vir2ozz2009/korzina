import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { CloudflareHttpError, CloudflareReleaseClient } from "./release-client";
import { bootstrapStable } from "./release-live-bootstrap";
import { ReleaseState } from "./release-state";

it.each([false, true])(
  "resumes first setup after lost deploy/state-insert response (state failure: %s)",
  async (loseStateInsert) => {
    const platform = new DatabaseSync(":memory:");
    const restore = new DatabaseSync(":memory:");
    const platformId = "11111111-1111-4111-8111-111111111111";
    const restoreId = "22222222-2222-4222-8222-222222222222";
    const client = new CloudflareReleaseClient("1".repeat(32), "test", async (url, init) => {
      const db = String(url).includes(platformId) ? platform : restore;
      const { sql, params } = JSON.parse(String(init?.body)) as { sql: string; params: string[] };
      if (sql.startsWith("INSERT INTO release_control") && loseStateInsert) {
        loseStateInsert = false;
        throw new Error("state insert interrupted");
      }
      const rows = db.prepare(sql).all(...params);
      return Response.json({ success: true, result: [{ success: true, results: rows }] });
    });
    const state = new ReleaseState((sql, params) => client.query(platformId, sql, params));
    const initial = { sha: "a".repeat(40), version: "initial-version" };
    let exists = false;
    let consoleReady = false;
    let attempts = 0;
    let migrations = 0;
    const deps: Parameters<typeof bootstrapStable>[0] = {
      client,
      ids: { platform: platformId, restore: restoreId },
      state,
      sha: initial.sha,
      demoRun: "42",
      approved: true,
      dns: [],
      routes: [],
      domains: [],
      async request(path) {
        if (path.startsWith("workers/")) {
          if (!exists) throw new CloudflareHttpError(404);
          return {};
        }
        return [];
      },
      async current() {
        return initial;
      },
      async migrate() {
        migrations++;
        platform.exec("CREATE TABLE IF NOT EXISTS shops (id TEXT)");
      },
      async deploy() {
        exists = true;
        if (++attempts === 1) throw new Error("lost response");
        consoleReady = true;
      },
      async noAutomaticBuilds() {},
      async smokeOnce() {},
      async verifyMediaDomain() {},
      async routing() {
        return [[], [], consoleReady ? [{ hostname: "console.korzina.app", service: "korzina-stable" }] : []];
      },
      async saveRoutingBaseline() {},
    };
    await expect(bootstrapStable(deps)).rejects.toThrow("lost response");
    expect(platform.prepare("SELECT sha FROM release_bootstrap").get()).toEqual({ sha: initial.sha });
    if (loseStateInsert) await expect(bootstrapStable(deps)).rejects.toThrow("state insert interrupted");
    deps.domains = consoleReady ? [{ hostname: "console.korzina.app", service: "korzina-stable" }] : [];
    await bootstrapStable(deps);
    expect(attempts).toBe(2);
    expect(migrations).toBe(2);
    expect((await state.read()).current).toEqual(initial);
    platform.close();
    restore.close();
  },
);
