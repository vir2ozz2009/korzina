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
      : Array.from({ length: 2850 }, (_, i) => i);
    for (let i of req) {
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
      if (i === 2849) fs.writeFileSync("frames/last.png", png);
      let rgb = await sharp(png).removeAlpha().raw().toBuffer();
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
