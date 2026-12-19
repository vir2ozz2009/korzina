const fs = require("node:fs"),
  { chromium } = require("playwright"),
  path = require("node:path");
const { once } = require("node:events");
async function run() {
  const browser = await chromium.launch({
    args: process.env.PROMO_SINGLE ? ["--single-process", "--disable-gpu"] : [],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    page.on("pageerror", (e) => {
      throw e;
    });
    await page.goto("file://" + path.resolve("film.html"));
    await page.evaluate(async () => {
      frame(20);
      await Promise.all([...document.images].map((i) => i.decode()));
      await document.fonts.ready;
    });
    const proof = process.argv.includes("--proof");
    const indexes = proof ? [0, 6, 19, 40, 75, 89, 106, 115, 125, 134, 143, 153, 163, 174, 187, 204, 231, 245, 257, 273, 286, 295, 314, 331, 345, 367, 378, 383, 392, 398, 430, 445, 457, 472, 481, 501, 506, 515, 524, 545, 565, 579, 590, 603, 611, 618, 633, 648, 673, 685, 702, 710, 726, 735, 758, 766, 793, 819, 844, 846, 883, 913, 934, 935] : Array.from({ length: 936 }, (_, i) => i);
    for (const i of indexes) {
      await page.evaluate((frameNumber) => frame(frameNumber), i);
      const img = await page.screenshot({ type: "png", timeout: 10000 });
      if (proof) fs.writeFileSync("frames/p" + i + ".png", img);
      else if (!process.stdout.write(img)) await once(process.stdout, "drain");
      if (i % 60 === 59) console.error(i + 1);
    }
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
