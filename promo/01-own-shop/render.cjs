const fs = require("node:fs"),
  { chromium } = require("playwright"),
  path = require("node:path");
const { once } = require("node:events");
async function run() {
  const browser = await chromium.launch({
    args: process.env.PROMO_SINGLE ? ["--single-process", "--disable-gpu"] : [],
  });
  try {
    fs.writeFileSync("frames/targets.js", "const targets=" + fs.readFileSync("frames/targets.json", "utf8"));
    const page = await browser.newPage({
      viewport: { width: 1080, height: 1920 },
      deviceScaleFactor: 1,
    });
    page.on("pageerror", (e) => console.error(e));
    await page.goto("file://" + path.resolve("film.html"));
    await page.evaluate(async () => {
      frame(20);
      await Promise.all([...document.images].map((i) => i.decode()));
      await document.fonts.ready;
    });
    const proof = process.argv.includes("--proof");
    const indexes = proof
      ? [
          22, 58, 83, 108, 142, 161, 207, 225, 259, 288, 314, 354, 375, 407, 445, 465, 506, 534, 551, 583,
          624, 645, 674, 695, 729, 763, 786, 835, 853, 881, 923, 944, 982,
        ]
      : Array.from({ length: 990 }, (_, i) => i);
    for (const i of process.argv.length > 3 ? process.argv.slice(3).map(Number) : indexes) {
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
