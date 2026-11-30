import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { stableD1Ids } from "../server/platform/config.ts";
import { assertStableArtifact } from "./release-artifact.ts";

export function assertRegularBuildTree(path: string): void {
  const info = lstatSync(path);
  if (info.isSymbolicLink() || (!info.isDirectory() && !info.isFile()))
    throw new Error("Сборка содержит недопустимую ссылку");
  if (info.isDirectory()) for (const name of readdirSync(path)) assertRegularBuildTree(join(path, name));
}
export function verifyReleaseBuild(root: string, sha: string): void {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Неверный SHA сборки");
  assertRegularBuildTree(root);
  const ids = stableD1Ids();
  const config = JSON.parse(readFileSync(join(root, "config.json"), "utf8"));
  if (
    Object.keys(config).some((key) => !["producer", "settings", "buildContext"].includes(key)) ||
    !config.settings ||
    Object.keys(config.settings).some((key) => key !== "accountId") ||
    !config.buildContext ||
    Object.keys(config.buildContext).some((key) => !["mode", "isPreview"].includes(key)) ||
    config.settings?.accountId !== "2dfac424ca4eaffa25ca82089bf82132" ||
    config.buildContext?.mode !== "production" ||
    config.buildContext?.isPreview !== false
  )
    throw new Error("Сборка предназначена не для стабильного выпуска");
  const base = join(root, "workers/default");
  assertStableArtifact(JSON.parse(readFileSync(join(base, "worker.config.json"), "utf8")), ids.platform, ids.restore);
  const html = readFileSync(join(base, "assets/index.html"), "utf8");
  if (!html.includes(`name="build-revision" content="${sha}"`)) throw new Error("Сборка содержит другую ревизию");
  if (!lstatSync(join(base, "bundle/index.js")).isFile()) throw new Error("Нет кода Worker");
}
if (import.meta.main) verifyReleaseBuild(process.argv[2] ?? "", process.argv[3] ?? "");
