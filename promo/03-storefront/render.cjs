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
    page.on("pageerror", (e) => { throw e; });
    await page.goto("file://" + path.resolve("film.html"));
    await page.evaluate(async () => {
      frame(170);
      await Promise.all([...document.images].map((i) => i.decode()));
      await document.fonts.ready;
    });
    const proof = process.argv.includes("--proof");
    const checks = JSON.parse(fs.readFileSync("samples.json","utf8"));
    const indexes = proof ? checks : Array.from({ length: 1320 }, (_, i) => i);
    const session=await page.context().newCDPSession(page);
    for (const i of indexes) {
      await page.evaluate((frameNumber) => frame(frameNumber), i);
      const img=Buffer.from((await session.send("Page.captureScreenshot",{
        format:"png", optimizeForSpeed:true, fromSurface:true
      })).data,"base64");
      if (proof || checks.includes(i)) fs.writeFileSync("frames/p" + i + ".png", img);
      if (!proof && !process.stdout.write(img)) await once(process.stdout, "drain");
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
