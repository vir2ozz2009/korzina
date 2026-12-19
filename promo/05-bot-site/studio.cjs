const path = require("node:path");
const { chromium } = require("playwright");
module.exports = async function studio(run) {
  const browser = await chromium.launch({
    args: process.env.PROMO_SINGLE ? ["--single-process", "--disable-gpu"] : [],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    page.on("pageerror", (err) => {
      throw err;
    });
    const errors = [];
    page.on("requestfailed", (r) => errors.push(r.url()));
    await page.goto("file://" + path.resolve("film.html"));
    await Promise.all(
      page.frames().map((f) =>
        f.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all([...document.images].map((i) => i.decode()));
        }),
      ),
    );
    if (errors.length) throw new Error(errors.join(", "));
    return await run(page);
  } finally {
    await browser.close();
  }
};
