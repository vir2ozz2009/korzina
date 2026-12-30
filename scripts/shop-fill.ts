import { readFile, stat, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { z } from "zod";
import { builderClient } from "./shop-fill/client.ts";
import { fillShop } from "./shop-fill/fill.ts";
import { shopFile, shopFiles } from "./shop-fill/spec.ts";

// Одна команда сборщика: черновик, наполнение, сверка (docs/shop-spec-prompt.md).
const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith("--")));
const [folder, ...rest] = args.filter((arg) => !arg.startsWith("--"));
try {
  if (!folder || rest.length || [...flags].some((flag) => !["--check", "--demo", "--open"].includes(flag)))
    throw new Error("Использование: npm run shop:fill -- <папка магазина с shop.json> [--check] [--open] [--demo]");
  const root = resolve(folder);
  const parsed = shopFile.safeParse(JSON.parse(await readFile(join(root, "shop.json"), "utf8")));
  if (!parsed.success) throw new Error(`shop.json:\n${z.prettifyError(parsed.error)}`);
  const locate = (path: string) => {
    const full = resolve(root, path);
    if (!full.startsWith(root + sep)) throw new Error(`Фото вне папки магазина: ${path}`);
    return full;
  };
  for (const path of shopFiles(parsed.data)) {
    const info = await stat(locate(path)).catch(() => undefined);
    if (!info?.isFile()) throw new Error(`Нет файла: ${path}`);
    if (info.size > 10 * 1024 * 1024) throw new Error(`Файл больше 10 МБ: ${path}`);
  }
  if (flags.has("--check")) {
    console.log(`shop.json в порядке: товаров ${parsed.data.products.length}`);
  } else {
    const key = process.env.KORZINA_BUILDER_KEY;
    if (!key) throw new Error("Нет KORZINA_BUILDER_KEY в секретах окружения агента");
    const client = builderClient({
      origin: flags.has("--demo") ? "https://demo.korzina.app" : "https://console.korzina.app",
      key,
      send: fetch,
    });
    const report = await fillShop(
      client,
      parsed.data,
      async (path) => new Uint8Array(await readFile(locate(path))),
      console.log,
      flags.has("--open"),
    );
    await writeFile(join(root, "fill-report.json"), `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Не удалось собрать магазин");
  process.exitCode = 1;
}
