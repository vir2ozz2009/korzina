import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

// Текст поверх картинки баннера, 2280 × 978: размеры сняты с образца docs/shops/banner-reference.jpg.
const fonts = ["cyrillic", "latin", "latin-ext", "vietnamese"];
const markup = (value: string) =>
  value.replace(/[&<>"]/gu, (character) => `&#${character.charCodeAt(0)};`).replaceAll("|", "<br>");
const mime = (bytes: Buffer) => (bytes[0] === 0x89 ? "image/png" : bytes[0] === 0xff ? "image/jpeg" : "image/webp");

const [source, output, title, text = "", ...rest] = process.argv.slice(2);
try {
  if (!source || !output?.endsWith(".png") || !title || rest.length)
    throw new Error('Использование: npm run shop:banner -- <картинка> <баннер.png> "<Заголовок>" ["<Подпись>"]');
  const photo = await readFile(source);
  const faces = await Promise.all(
    fonts.map(async (name) => {
      const file = `../node_modules/@fontsource-variable/inter/files/inter-${name}-wght-normal.woff2`;
      const data = (await readFile(new URL(file, import.meta.url))).toString("base64");
      return `@font-face{font-family:Inter${name};font-weight:100 900;src:url(data:font/woff2;base64,${data})}`;
    }),
  );
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : undefined,
  );
  try {
    const page = await browser.newPage({ viewport: { width: 2280, height: 978 } });
    await page.setContent(`<style>${faces.join("")}
      body{margin:0;color:#282522;font-family:${fonts.map((name) => `Inter${name}`).join()}}
      img{position:absolute;width:2280px;height:978px;object-fit:cover}
      div{position:absolute;left:128px;top:0;height:978px;width:1000px;display:flex;flex-direction:column;justify-content:center;box-sizing:border-box;padding-bottom:54px}
      h1{margin:0;font-size:108px;line-height:117px;font-weight:700;letter-spacing:-.01em}
      p{margin:56px 0 0 6px;font-size:42px;line-height:57px}
      </style><img src="data:${mime(photo)};base64,${photo.toString("base64")}">
      <div><h1>${markup(title)}</h1>${text ? `<p>${markup(text)}</p>` : ""}</div>`);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await document.querySelector("img")?.decode();
    });
    const lines = async (selector: string, height: number) =>
      page
        .locator(selector)
        .evaluateAll((items, size) => Math.max(0, ...items.map((i) => i.clientHeight / size)), height);
    if ((await lines("h1", 117)) > 2 || (await lines("p", 57)) > 2)
      throw new Error("Текст длиннее двух строк — сократите");
    await page.screenshot({ path: output });
    console.log(output);
  } finally {
    await browser.close();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Не удалось собрать баннер");
  process.exitCode = 1;
}
