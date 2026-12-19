const { chromium } = require("playwright");
const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  path = require("node:path");
async function review() {
  fs.writeFileSync("frames/targets.js", "const targets=" + fs.readFileSync("frames/targets.json", "utf8"));
  const browser = await chromium.launch({
    args: process.env.PROMO_SINGLE ? ["--single-process", "--disable-gpu"] : [],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.goto("file://" + path.resolve("film.html"));
    await page.evaluate(async () => {
      frame(19);
      await Promise.all([...document.images].map((i) => i.decode()));
      await document.fonts.ready;
    });
    const metrics = await page.evaluate(() => {
      const tapsAt = [],
        paAt = [],
        markers = [],
        show = (id) => getComputedStyle(el(id)).visibility === "visible";
      const rect = (id) => el(id).getBoundingClientRect();
      const require = (value, msg) => {
        if (!value) throw Error(msg);
      };
      for (let i = 0; i < 576; i++) {
        frame(i);
        if (i === 19) {
          const range = new Range();
          range.selectNodeContents(el("title"));
          const b = range.getBoundingClientRect();
          require(b.left >= 45 && b.right <= 1035, "title overflow");
          require(getComputedStyle(el("scene")).filter.includes("blur"), "intro blur");
        }
        if (i === 36)
          require(Math.abs(rect("buyer").height - 1500) < 0.05 &&
            Math.abs(rect("buyer").y - 300) < 0.05, "T1");
        if (i === 81) require(getComputedStyle(el("cards")).getPropertyValue("--strike") == 1, "strike");
        if (i === 111) require(sel(".dialog").style.opacity === "1", "message");
        if (i === 234)
          require(Math.abs(rect("catalog").y - rect("shop").y - (88 - 400) * scale) < 0.1, "scroll");
        if (i === 354) require(Math.abs(rect("buyer").height - 2400) < 0.1, "zoom");
        if (
          el("ring") &&
          el("ring").style.opacity === "0.6" &&
          parseFloat(el("ring").style.width) * scale > 119.9
        )
          tapsAt.push(i);
        if (+el("pa").style.opacity > 0) {
          paAt.push(i);
          const gap =
            rect("success").y +
            ((88 + targets.toast[1] - 21.5) * rect("success").width) / 390 -
            rect("pa").bottom;
          require(gap >= 21.9 && gap <= 40.1, "pointer " + gap);
        }
        for (const [id, start] of Object.entries({
          shop: 153,
          added: 255,
          cart: 279,
          success: 321,
          linked: 411,
          done: 420,
        }))
          require(show(id) === i >= start, id + " " + i);
        for (const [k, o] of [...el("end").children].entries())
          if (+o.style.opacity === 1 && !markers[k]) markers[k] = i;
        require((el("buyer").style.display === "none") === i >= 486, "end");
      }
      return { tapsAt, pa: [paAt[0], paAt.at(-1)], markers };
    });
    console.log(metrics);
    assert.deepEqual(metrics, {
      tapsAt: [141, 252, 276, 306, 408],
      pa: [325, 377],
      markers: [486, 492, 501, 510],
    });
  } finally {
    await browser.close();
  }
}
review().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
