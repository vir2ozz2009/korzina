const fs = require("fs"),
  path = require("path"),
  { chromium } = require("playwright");
async function studio(run) {
  const browser = await chromium.launch({
    args: process.env.PROMO_SINGLE ? ["--single-process", "--disable-gpu"] : [],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    page.on("pageerror", (e) => {
      throw e;
    });
    const read = (f) => fs.readFileSync("assets/" + f, "utf8");
    const css =
      read("ui.css") +
      "\n*{transition:none!important;animation:none!important;scrollbar-width:none!important}html,body{height:740px!important;overflow:hidden;background:#f3f3f3}main{will-change:auto}";
    const fragments = Object.fromEntries(
      ["catalog", "table", "form"].map((id) => [
        id,
        "<style>" + css + "</style><body>" + read(id + ".html") + "</body>",
      ]),
    );
    await page.goto("file://" + path.resolve("film.html"));
    await page.evaluate((input) => mount(input), fragments);
    return await run(page);
  } finally {
    await browser.close();
  }
}
module.exports = studio;
