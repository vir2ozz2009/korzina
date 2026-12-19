const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");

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
      await Promise.all([...document.images].map((img) => img.decode()));
      await document.fonts.ready;
      function check(value, key) {
        if (!value) throw new Error(key);
      }
      const rect = (q) => sel(q).getBoundingClientRect();
      const opacity = (q) => Number(getComputedStyle(sel(q)).opacity);
      check(rect("#title").height < 280 && opacity("#title") === 1, "Opening");
      for (const [j, n] of [54, 69, 84, 99, 114].entries()) {
        frame(n);
        const first = rows.find((row) => Math.abs(row.getBoundingClientRect().top - rect("#rows").top) < 1);
        check(
          first?.textContent.includes(messages[4 - j]) && el("count").textContent === String(counts[j]),
          "Chat " + j,
        );
        check(Math.abs(rect("#chats").height - 1500) < 0.01 && Math.abs(rect("#chats").top - 300) < 0.01, "T1");
      }
      for (const [t, id] of taps) {
        frame(36 + Math.round(30 * t));
        check(ring.closest(".phone").id === id && Math.abs(rect("#ring").width - 120) < 0.1, "Tap " + t);
        check(Math.abs(opacity("#ring") - 0.6) < 0.001, "Ring opacity");
      }
      frame(188);
      const gap = rect("#pa").top - rect(".outgoing .store").bottom;
      check(gap >= 22 && gap <= 40 && opacity("#pa") === 1, "Store caption");
      frame(433);
      check(rect("#ps").bottom < rect("#notice").top && opacity("#ps") === 1, "Order caption");
      for (const [i, id] of [
        [282, "buyer"],
        [492, "vendor"],
      ]) {
        frame(i);
        check(Math.abs(rect("#" + id).height - 2400) < 0.1, "Zoom " + i);
      }
      frame(383);
      check(getComputedStyle(el("done")).visibility === "hidden", "Before cut");
      frame(384);
      check(getComputedStyle(el("done")).visibility === "visible", "After cut");
      frame(530);
      const start = rect("#site img").toJSON();
      frame(555);
      check(JSON.stringify(start) === JSON.stringify(rect("#site img").toJSON()), "Stationary shop");
      check(opacity(".web") === 1 && opacity("#site .telegram") === 0, "Address");
      frame(585);
      check(opacity(".cta") === 1 && rect(".logo").width === 260, "End");
    });
    assert.equal(await page.locator("#who,#links").count(), 0);
    console.log("OK: opening, 5 chats, T1, 7 taps, both captions and zooms, cut, web, end");
  } finally {
    await browser.close();
  }
}
review().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
