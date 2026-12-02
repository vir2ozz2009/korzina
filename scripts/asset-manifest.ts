import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

// Enumerate the final emitted files: HTML only knows the eager part of the graph.
export function assetManifest(revision: string): Plugin {
  return {
    name: "published-asset-manifest",
    apply: "build",
    applyToEnvironment: (environment) => environment.name === "client",
    writeBundle(options) {
      if (!options.dir) throw new Error("Нет каталога клиентской сборки");
      const directory = join(options.dir, "assets");
      const assets = readdirSync(directory, { recursive: true })
        .filter((path): path is string => typeof path === "string" && /\.(?:js|css)$/.test(path))
        .map((path) => `/assets/${path}`)
        .sort();
      writeFileSync(join(directory, `manifest-${revision}.json`), JSON.stringify({ revision, assets }));
    },
  };
}
