// Сверка изменённого блока с одобренной ревизией холста (implementation.md, п. 4).
// node scripts/canvas-diff.ts --canvas <URL ревизии с embed=true> --build <URL сборки>
//   --canvas-selector <css> --build-selector <css> [--canvas-click <текст>]... [--build-click <текст>]...
//   [--width 390] [--tolerance 2]
// Печатает только отличия; код выхода 1, если они есть.
import { parseArgs } from "node:util";
import { chromium, type Page } from "@playwright/test";
import { type Block, diffBlocks } from "./canvas-diff-core.ts";

const { values } = parseArgs({
  options: {
    canvas: { type: "string" },
    build: { type: "string" },
    "canvas-selector": { type: "string" },
    "build-selector": { type: "string" },
    "canvas-click": { type: "string", multiple: true, default: [] },
    "build-click": { type: "string", multiple: true, default: [] },
    width: { type: "string", default: "390" },
    tolerance: { type: "string", default: "2" },
  },
});
const need = (key: "canvas" | "build" | "canvas-selector" | "build-selector") => {
  const value = values[key];
  if (!value) throw new Error(`Нужен --${key}`);
  return value;
};

async function read(page: Page, url: string, selector: string, clicks: string[]): Promise<Block> {
  await page.goto(url);
  for (const text of clicks) {
    const option = page.getByRole("option", { name: text, exact: true });
    if (await option.count()) await option.first().locator("..").selectOption({ label: text });
    else await page.getByText(text, { exact: true }).first().click();
  }
  const root = page.locator(selector).first();
  await root.waitFor({ timeout: 15_000 });
  return root.evaluate((element) => {
    const base = element.getBoundingClientRect();
    const rows = [];
    for (const node of element.querySelectorAll<HTMLElement>("*")) {
      const own = [...node.childNodes]
        .filter((child) => child.nodeType === Node.TEXT_NODE)
        .map((child) => child.textContent ?? "")
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      const media = /^(svg|img|input)$/i.test(node.tagName) || node.getAttribute("role") === "switch";
      const rect = node.getBoundingClientRect();
      if ((!own && !media) || rect.width === 0 || rect.height === 0) continue;
      if (media && node.parentElement?.closest("svg")) continue;
      const style = getComputedStyle(node);
      if (style.visibility === "hidden" || Number(style.opacity) === 0) continue;
      rows.push({
        text: own || `[${node.getAttribute("role") ?? node.tagName.toLowerCase()}]`,
        size: style.fontSize,
        line: style.lineHeight,
        weight: style.fontWeight,
        color: style.color,
        x: Math.round(rect.left - base.left),
        y: Math.round(rect.top - base.top),
        w: Math.round(rect.width),
        h: Math.round(rect.height),
      });
    }
    return { width: Math.round(base.width), height: Math.round(base.height), rows };
  });
}

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH });
try {
  const viewport = { width: Number(values.width), height: 844 };
  const canvas = await read(
    await browser.newPage({ viewport }),
    need("canvas"),
    need("canvas-selector"),
    values["canvas-click"],
  );
  const build = await read(
    await browser.newPage({ viewport }),
    need("build"),
    need("build-selector"),
    values["build-click"],
  );
  const differences = diffBlocks(canvas, build, Number(values.tolerance));
  console.log(`Строк: холст ${canvas.rows.length}, сборка ${build.rows.length}. Отличий: ${differences.length}`);
  for (const [i, line] of differences.entries()) console.log(`${i + 1}. ${line}`);
  process.exitCode = differences.length ? 1 : 0;
} finally {
  await browser.close();
}
