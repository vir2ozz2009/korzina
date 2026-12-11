import { posix } from "node:path";
import { fileLengthBaseline } from "./file-length-baseline.ts";

export interface SourceFile {
  path: string;
  content: string;
}

const sourceExtension = /\.(?:[cm]?[jt]sx?|css)$/;
const restrictedUi = /^src\/(?:features|routes|ui)\//;
const literalColor = /#[\da-f]{3,8}\b|\brgba?\s*\(/i;
const arbitraryPixels = /\[[^\]\n]*\d(?:\.\d+)?px[^\]\n]*\]/;
// PF-A permits the existing platform bot only for operational backup/usage alerts.
const operationalBotFiles = new Set([
  "cloudflare.config.ts",
  "server/auth/config.ts",
  "server/backup/alerts.ts",
  "server/backup/alerts.test.ts",
  "server/backup/monitoring.test.ts",
]);
const imports = /\b(?:from\s*|import\s*(?:\(\s*)?|require\s*\(\s*)['"]([^'"]+)['"]/g;

function resolveImport(file: string, specifier: string): string {
  if (specifier.startsWith(".")) return posix.normalize(posix.join(posix.dirname(file), specifier));
  if (specifier.startsWith("@/")) return `src/${specifier.slice(2)}`;
  return specifier.replace(/^\//, "");
}

export function inspectSource({ path, content }: SourceFile) {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!sourceExtension.test(path)) return { errors, warnings };
  if (
    path.startsWith("src/") &&
    path.endsWith(".css") &&
    !["src/styles/tokens.css", "src/styles/main.css"].includes(path)
  )
    errors.push(`${path}: стили должны быть Tailwind-классами на токенах`);
  const report = (message: string) => errors.push(`${path}: ${message}`);
  // BUG-035: render complete photo values through shared components. Uploads and
  // document adapters have different contracts; this guard concerns screen JSX.
  if (path.startsWith("src/features/") && path.endsWith(".tsx") && !path.endsWith(".test.tsx")) {
    if (
      /<Img\b[^>]*\{\.\.\.[^}]*\.(?:photo|image)\b/.test(content) ||
      /\bimage\s*(?:\?\.|\.)\s*(?:src|srcSet)\b|\bphoto\s*\?*\.\s*original\b/.test(content) ||
      /\b(?:src|srcSet|logo)\s*=\s*\{[^}]*\.(?:image|photo)\b/.test(content) ||
      /\bimage\s*[:=]\s*\{?\s*\w+\.photo\b/.test(content)
    )
      report("BUG-035 · передайте целое фото общему компоненту; материал преобразуйте через materialVisual");
  }
  if (
    (path === "cloudflare.config.ts" || path.startsWith("server/")) &&
    [...content.matchAll(/PLATFORM_BOT_\w*/gu)].some(
      (match) => match[0] !== "PLATFORM_BOT_TOKEN" || !operationalBotFiles.has(path),
    )
  )
    report("BOT1.1 · платформенный бот разрешён только для эксплуатационных оповещений");
  const lines = content.trimEnd().split("\n").length;
  const ceiling = fileLengthBaseline[path] ?? 250;
  if (lines > ceiling) report(`длина ${lines} строк, максимум ${ceiling}`);
  else if (lines > 250) warnings.push(`${path}: длина ${lines} строк, разрешено до ${ceiling} при цели 250`);

  if (restrictedUi.test(path)) {
    if (literalColor.test(content)) report("цвета задаются токенами");
    if (arbitraryPixels.test(content)) report("произвольные px-классы запрещены");
    if (/\bbg-primary\b/.test(content) && /\btext-white\b/.test(content)) {
      report("для bg-primary используйте text-primary-foreground");
    }
    if (/\bstyle\s*=\s*\{[\s\S]*?\b(?:\w*[Cc]olor|color|background|fill|stroke)['"]?\s*[:\]]/.test(content)) {
      report("inline style с цветом запрещён");
    }
  }

  if (path.startsWith("src/routes/") && /\b(?:fetch\s*\(|api\s*(?:\?\.)?\.)/.test(content)) {
    report("маршрут обращается к API напрямую; вынесите запрос в features/<feature>/api.ts");
  }
  if (path.startsWith("src/features/") && /(?:\*\s*100\b|\/\s*100\b|\b100\s*\*|\.\s*toFixed\s*\()/.test(content)) {
    report("арифметика денег разрешена только в src/shared/money.ts");
  }

  const ownFeature = /^src\/features\/([^/]+)\//.exec(path)?.[1];
  for (const match of content.matchAll(imports)) {
    const target = resolveImport(path, match[1]);
    // F3: Hono RPC needs exactly one erased AppType import; runtime server imports stay forbidden.
    const rpcType =
      path === "src/shared/api.ts" &&
      target === "server/index" &&
      /import\s+type\s*\{\s*AppType\s*\}\s*from\s*$/.test(
        content.slice(0, match.index + match[0].indexOf(match[1]) - 1),
      );
    if (path.startsWith("src/") && target.startsWith("server/") && !rpcType) {
      report(`клиент импортирует сервер: ${match[1]}`);
    }
    if (path.startsWith("server/") && target.startsWith("src/features/")) {
      report(`сервер импортирует клиентскую фичу: ${match[1]}`);
    }
    const otherFeature = /^src\/features\/([^/]+)(.*)$/.exec(target);
    if (
      ownFeature &&
      otherFeature &&
      otherFeature[1] !== ownFeature &&
      otherFeature[2] !== "" &&
      !/^\/index(?:\.[cm]?[jt]sx?)?$/.test(otherFeature[2])
    ) {
      report(`внутренности другой фичи: ${match[1]}`);
    }
  }
  return { errors, warnings };
}
