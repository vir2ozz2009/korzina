import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stableD1Ids } from "../server/platform/config.ts";
import { authorizeRelease } from "./release-authorize.ts";
import { verifyReleaseBuild } from "./release-build-verify.ts";
import { CloudflareReleaseClient } from "./release-client.ts";
import { assertUploadedBindings, candidateVersion, releaseForVersion } from "./release-cloudflare.ts";
import { promote, type ReleaseAdapter, rollback } from "./release-control.ts";
import { bootstrapStable } from "./release-live-bootstrap.ts";
import { releaseChecks } from "./release-live-checks.ts";
import { compareMigrationRevisions } from "./release-migrations.ts";
import { reconcileRelease } from "./release-reconcile.ts";
import { assertReleaseRouting } from "./release-routing.ts";
import { cloudflareRouting } from "./release-routing-adapter.ts";
import { initializeRouting } from "./release-routing-initialize.ts";
import { writeReleaseSecrets } from "./release-secrets.ts";
import { ReleaseState } from "./release-state.ts";
import { waitForReleaseCheck } from "./release-wait.ts";

const account = "2dfac424ca4eaffa25ca82089bf82132";
const worker = "korzina-stable";
const repo = process.cwd();
const operation = process.argv[2] ?? "";
const sha = process.argv[3] ?? "";
const demoRun = process.argv[4] ?? "";
const targetSha = process.argv[5] ?? "";
authorizeRelease(operation, sha, demoRun, targetSha, true);
const ids = stableD1Ids();
const client = new CloudflareReleaseClient(account, process.env.CLOUDFLARE_API_TOKEN ?? "");
const state = new ReleaseState((sql, params) => client.query(ids.platform, sql, params));
const git = (args: string[]) => execFileSync("git", args, { cwd: repo, encoding: "utf8" });
const cf = (args: string[]) => execFileSync("node_modules/.bin/cf", args, { cwd: repo, stdio: "inherit" });
const request = (path: string, body?: unknown) => client.request(path, body);
let migrationDir: string | undefined;
let secretsDir: string | undefined;

const {
  verifyResources,
  verifyMediaDomain,
  verifyWildcardTls,
  noAutomaticBuilds,
  routing,
  saveRoutingBaseline,
  verifyRoutingBaseline,
  current,
  versionList,
  smokeOnce,
  smoke,
} = releaseChecks(client, ids);

const adapter: ReleaseAdapter = {
  async withLock(fn) {
    const saved = await state.read();
    const actual = await current();
    if (saved.current.sha !== actual.sha || saved.current.version !== actual.version)
      throw new Error("Состояние выпуска расходится с Cloudflare");
    return fn();
  },
  async assertApproval(candidate, run) {
    authorizeRelease("promote", candidate, String(run), "", true);
  },
  current,
  async previous() {
    const saved = await state.read();
    if (!saved.previous) throw new Error("Нет предыдущей стабильной версии");
    return saved.previous;
  },
  async assertCompatible(previous, next) {
    compareMigrationRevisions(previous, next, repo);
  },
  async prepare(candidate) {
    verifyReleaseBuild(join(repo, ".cloudflare/output/v1"), candidate);
    const before = (await versionList()).map((item) => item.id);
    const active = await current();
    const index = before.indexOf(active.version);
    if (index < 0 || index > 98) throw new Error("Текущая версия выпадет из 100 доступных для возврата");
    if (!secretsDir) throw new Error("Секреты выпуска не подготовлены");
    cf([
      "workers",
      "versions",
      "create",
      "--prebuilt",
      "--mode",
      "production",
      "--tag",
      candidate,
      "--secrets-file",
      join(secretsDir, "secrets.json"),
    ]);
    const version = candidateVersion(await versionList(), candidate, before);
    const detail = await request(`workers/workers/${worker}/versions/${version}`);
    assertUploadedBindings(detail, ids.platform, ids.restore);
    return releaseForVersion(detail, version);
  },
  async migrate() {
    migrationDir = mkdtempSync(join(tmpdir(), "korzina-migrations-"));
    const directory = "server/platform/migrations";
    const paths = git(["ls-tree", "-z", "--name-only", sha, `${directory}/`])
      .split("\0")
      .filter((path) => path.endsWith(".sql"));
    if (!paths.length) throw new Error("Нет миграций кандидата");
    for (const path of paths) {
      const name = path.slice(directory.length + 1);
      if (!/^\d{4}_[a-zA-Z0-9_-]+\.sql$/.test(name)) throw new Error("Недопустимое имя миграции");
      writeFileSync(join(migrationDir, name), git(["show", `${sha}:${path}`]));
    }
    cf(["d1", "migrations", "apply", ids.platform, "--dir", migrationDir, "--mode", "production"]);
  },
  async deploy(release) {
    await request(`workers/scripts/${worker}/deployments`, {
      strategy: "percentage",
      versions: [{ version_id: release.version, percentage: 100 }],
      code_update_strategy: { mode: "immediate" },
    });
  },
  async confirm(release) {
    await waitForReleaseCheck(async () => {
      if ((await current()).version !== release.version) throw new Error("Версия ещё не видна в Cloudflare");
    }, 240_000);
  },
  smoke,
  async begin(from, to) {
    const ids = (await versionList()).map((item) => item.id);
    if (!ids.includes(from.version) || !ids.includes(to.version)) throw new Error("Версия недоступна для переключения");
    await state.begin(from, to);
  },
  async complete(from, to) {
    await state.complete(from, to);
  },
  async abort(from, to) {
    await state.abort(from, to);
  },
};

try {
  await verifyResources();
  const [dns, routes, domains] = await routing();
  if (operation === "bootstrap") {
    await bootstrapStable({
      client,
      ids,
      state,
      sha,
      demoRun,
      dns,
      routes,
      domains,
      request,
      current,
      routing,
      approved: process.env.STABLE_BOOTSTRAP_APPROVED === "yes",
      noAutomaticBuilds,
      smokeOnce,
      verifyMediaDomain,
      saveRoutingBaseline,
      migrate: () => adapter.migrate(),
      async deploy() {
        verifyReleaseBuild(join(repo, ".cloudflare/output/v1"), sha);
        secretsDir = mkdtempSync(join(tmpdir(), "korzina-release-secrets-"));
        writeReleaseSecrets(secretsDir, process.env);
        cf([
          "deploy",
          "--prebuilt",
          "--mode",
          "production",
          "--tag",
          sha,
          "--secrets-file",
          join(secretsDir, "secrets.json"),
        ]);
      },
    });
  } else if (operation === "initialize") {
    await initializeRouting({
      approved: process.env.STABLE_BOOTSTRAP_APPROVED === "yes",
      sha,
      state,
      current,
      adapter: cloudflareRouting({
        client,
        zone: "a323e0d92c93cbacba36cb63cab34f8f",
        inventory: routing,
        async verifyProtected() {
          const [dns, , domains] = await routing();
          await verifyRoutingBaseline(dns, domains);
        },
      }),
      async verifyReady() {
        await verifyMediaDomain();
        await verifyWildcardTls();
        await noAutomaticBuilds();
      },
      async verifyInstalled() {
        const [dns, routes, domains] = await routing();
        assertReleaseRouting(dns, routes, domains);
      },
      smokeConsole: (release) => smokeOnce(release, false),
    });
  } else if (operation === "promote") {
    assertReleaseRouting(dns, routes, domains);
    await verifyMediaDomain();
    await noAutomaticBuilds();
    await verifyRoutingBaseline(dns, domains);
    secretsDir = mkdtempSync(join(tmpdir(), "korzina-release-secrets-"));
    writeReleaseSecrets(secretsDir, process.env);
    await promote(adapter, sha, Number(demoRun));
  } else if (operation === "reconcile") {
    assertReleaseRouting(dns, routes, domains);
    await verifyMediaDomain();
    await noAutomaticBuilds();
    await verifyRoutingBaseline(dns, domains);
    await reconcileRelease({ state, fromSha: sha, targetSha, current, smoke });
  } else if (operation === "rollback") {
    assertReleaseRouting(dns, routes, domains);
    await verifyMediaDomain();
    await noAutomaticBuilds();
    await verifyRoutingBaseline(dns, domains);
    await rollback(adapter, sha, targetSha);
  } else throw new Error("Неизвестная операция");
  console.log(`Операция ${operation} подтверждена.`);
} finally {
  if (migrationDir) rmSync(migrationDir, { recursive: true, force: true });
  if (secretsDir) rmSync(secretsDir, { recursive: true, force: true });
}
