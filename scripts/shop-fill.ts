import { readFile, stat, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { z } from "zod";
import { photoAnalyzer } from "./shop-fill/browser.ts";
import { builderClient } from "./shop-fill/client.ts";
import { fillShop } from "./shop-fill/fill.ts";
import { shopFile, shopFiles, withoutPhoto } from "./shop-fill/spec.ts";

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
    const bare = withoutPhoto(parsed.data);
    console.log(`shop.json в порядке: товаров ${parsed.data.products.length}`);
    if (bare.length) console.log(`Видимых товаров без фото: ${bare.length} — сгенерируйте: ${bare.join("; ")}`);
  } else {
    const key = process.env.KORZINA_BUILDER_KEY;
    if (!key) throw new Error("Нет KORZINA_BUILDER_KEY в секретах окружения агента");
    const client = builderClient({
      origin: flags.has("--demo") ? "https://demo.korzina.app" : "https://console.korzina.app",
      key,
      send: fetch,
    });
    // Без браузера магазин тоже соберётся: размеры фото витрина тогда определит сама.
    const analyzer = await photoAnalyzer().catch(() => console.log("Браузера нет: фото загрузятся без разбора цветов"));
    const read = async (path: string) => {
      const bytes = new Uint8Array(await readFile(locate(path)));
      return { bytes, metadata: await analyzer?.analyze(bytes) };
    };
    const report = await fillShop(client, parsed.data, read, console.log, flags.has("--open")).finally(() =>
      analyzer?.close(),
    );
    await writeFile(join(root, "fill-report.json"), `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Не удалось собрать магазин");
  process.exitCode = 1;
}
