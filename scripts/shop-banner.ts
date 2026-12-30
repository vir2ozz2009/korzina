import { readFile } from "node:fs/promises";
import { launchBrowser, mime } from "./shop-fill/browser.ts";

// Баннер под рамку главной 311 × 160, снимок в 7 раз крупнее. Размеры ниже — как на телефоне.
const frame = { width: 311, height: 160 };
const fonts = ["cyrillic", "latin", "latin-ext", "vietnamese"];
const markup = (value: string) =>
  value.replace(/[&<>"]/gu, (character) => `&#${character.charCodeAt(0)};`).replaceAll("|", "<br>");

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
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({ viewport: frame, deviceScaleFactor: 7 });
    await page.setContent(`<style>${faces.join("")}
      body{margin:0;color:#282522;font-family:${fonts.map((name) => `Inter${name}`).join()}}
      img{position:absolute;width:311px;height:160px;object-fit:cover;object-position:right}
      div{position:absolute;left:16px;top:0;height:160px;width:156px;display:flex;flex-direction:column;justify-content:center}
      h1{margin:0;font-size:22px;line-height:24px;font-weight:700;letter-spacing:-.01em}
      p{margin:8px 0 0;font-size:13px;line-height:17px}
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
    const wide = await page.locator("h1,p").evaluateAll((items) => items.some((i) => i.scrollWidth > i.clientWidth));
    if (wide) throw new Error("Слово не помещается в левую половину — замените короче");
    if ((await lines("h1", 24)) > 2 || (await lines("p", 17)) > 2)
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
