const path = require("node:path"),
  { chromium } = require("playwright");
module.exports = async function studio(work) {
  const browser = await chromium.launch({
    args: process.env.PROMO_SINGLE ? ["--single-process", "--disable-gpu"] : [],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on("pageerror", (e) => {
      throw e;
    });
    page.on("requestfailed", (r) => errors.push(r.url()));
    await page.goto("file://" + path.resolve("film.html"));
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode()));
      placeLetters();
      frame(0);
    });
    if (errors.length) throw Error(errors.join(", "));
    return await work(page);
  } finally {
    await browser.close();
  }
};
