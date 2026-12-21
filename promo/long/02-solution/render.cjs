const { chromium } = require("playwright"),
  fs = require("fs"),
  path = require("path"),
  sharp = require("sharp"),
  { once } = require("events");
const { pathToFileURL } = require("url");
const proof = process.argv.includes("--proof");
async function run() {
  fs.mkdirSync("frames", { recursive: true });
  const browser = await chromium.launch({
    args: process.env.PROMO_SINGLE ? ["--single-process", "--disable-gpu"] : [],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on("pageerror", (e) => {
      console.error(e);
      errors.push(e);
    });
    await page.goto(pathToFileURL(path.resolve("film.html")).href);
    await page.evaluate(async () => {
      await Promise.all([...document.images].map((i) => i.decode()));
      await document.fonts.ready;
    });
    const cdp = await page.context().newCDPSession(page);
    const req = proof
      ? process.argv.slice(3).map((n) => Math.round(n * 30))
      : Array.from({ length: 3060 }, (_, i) => i);
    // На статичных участках повторяем уже отрисованный кадр без изменения частоты.
    const stills = [
      [1.1, 2.75],
      [5.78, 6.33],
      [7.4, 8.4],
      [9.31, 10.61],
      [15.27, 16.39],
      [23.5, 24.51],
      [25.68, 26.56],
      [35.36, 36.36],
      [38.19, 38.98],
      [39.93, 41.25],
      [42.32, 43.68],
      [45.31, 46.19],
      [47.65, 48.5],
      [49.56, 50.37],
      [51.04, 52.25],
      [53.38, 54.16],
      [55.78, 57.28],
      [58.35, 60.42],
      [62.51, 64.25],
      [65.12, 66.58],
      [67.68, 69.31],
      [71.11, 74.57],
      [75.31, 76.94],
      [78.1, 80.09],
      [81.21, 82.65],
      [83.55, 85.36],
      [86.36, 88.01],
      [88.89, 89.56],
      [91.48, 94.95],
      [96.21, 98.17],
      [98.91, 101.83],
    ];
    let last;
    for (let i of req) {
      if (!proof && stills.some(([a, b]) => i > Math.ceil(a * 30) && i <= Math.floor(b * 30))) {
        if (!process.stdout.write(last)) await once(process.stdout, "drain");
        continue;
      }
      await page.evaluate((n) => frame(n), i);
      if (errors.length) throw errors[0];
      let png = Buffer.from(
        (await cdp.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true })).data,
        "base64",
      );
      if (proof) {
        await sharp(png)
          .resize(360)
          .png()
          .toFile("frames/p" + i + ".png");
        continue;
      }
      if (i === 3059) fs.writeFileSync("frames/last.png", png);
      let rgb = await sharp(png).removeAlpha().raw().toBuffer();
      last = rgb;
      if (rgb.length !== 1080 * 1920 * 3) throw Error("Unexpected size");
      if (!process.stdout.write(rgb)) await once(process.stdout, "drain");
      if (i % 150 === 149) console.error(i + 1);
    }
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
