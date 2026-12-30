import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build } from "vite";
import type { PhotoMetadata } from "../../src/shared/contracts/media.ts";

export const launchBrowser = () =>
  chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : undefined);
export const mime = (bytes: Uint8Array) =>
  bytes[0] === 0x89 ? "image/png" : bytes[0] === 0xff ? "image/jpeg" : "image/webp";

/** Тот же разбор фото, что в кабинете при загрузке: размеры, рамка предмета и цвета сохраняются вместе с файлом. */
export async function photoAnalyzer() {
  const entry = fileURLToPath(new URL("../../src/shared/photo-analysis.ts", import.meta.url));
  const built = await build({
    configFile: false,
    logLevel: "silent",
    build: { write: false, lib: { entry, formats: ["iife"], name: "korzinaPhoto" } },
  });
  const output = [built].flat()[0];
  const code = "output" in output ? output.output[0].code : "";
  const browser = await launchBrowser();
  const page = await browser.newPage();
  await page.addScriptTag({ content: code.replace(/^var korzinaPhoto/u, "window.korzinaPhoto") });
  return {
    analyze: (bytes: Uint8Array): Promise<PhotoMetadata> =>
      page.evaluate(
        async ({ data, type }) => {
          const { korzinaPhoto } = window as unknown as {
            korzinaPhoto: { analyzePhoto: (file: Blob) => Promise<PhotoMetadata> };
          };
          const raw = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
          return korzinaPhoto.analyzePhoto(new Blob([raw], { type }));
        },
        { data: Buffer.from(bytes).toString("base64"), type: mime(bytes) },
      ),
    close: () => browser.close(),
  };
}
