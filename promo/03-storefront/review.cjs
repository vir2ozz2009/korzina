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

      const on = (k) => shots[k].style.display === "block" && Number(shots[k].style.opacity) > 0;
      frame(45);
      check(rect("#hero").height === 1500 && rect("#hero").top === 300, "T1");
      for (const [time, key] of [
        [0.9, "heroherb"],
        [1.6, "herosea"],
        [2.3, "heroraspberry"],
        [3.7, "herb"],
        [6.4, "hue10"],
        [7.6, "categories"],
        [8.4, "home1"],
        [9.8, "brands"],
        [10.7, "long2"],
        [12.4, "form-1"],
        [13.2, "form0"],
        [14.6, "form12"],
        [15.3, "pick1"],
        [15.6, "pick2"],
        [16.4, "form18"],
        [17.2, "home3"],
        [18.8, "shop"],
        [19.4, "detail"],
      ]) {
        frame(36 + Math.round(time * 30));
        check(on(key), key);
      }
      frame(150);
      check(
        Math.abs(rect("#left").height - 1180) < 0.05 && rect("#right").left - rect("#left").right === 40,
        "T2",
      );
      for (const [start, key] of [
        [3.2, "green"],
        [4.4, "color"],
        [7.8, "categories"],
        [10, "brands"],
        [12.6, "photo"],
        [15.3, "berry"],
        [16.6, "save"],
        [18.8, "tile"],
      ]) {
        frame(36 + Math.round(start * 30));
        const r = rect("#ring");
        check(
          Math.abs(r.width - 120) < 0.1 &&
            opacity("#ring") === 0.6 &&
            r.x >= 0 &&
            r.right <= 1080 &&
            r.y >= 0 &&
            r.bottom <= 1920,
          "Tap " + key,
        );
      }
      for (const [n, text] of [
        [200, "Свой цвет"],
        [280, "Скрыть раздел"],
      ]) {
        frame(n);
        check(
          opacity("#pa") === 1 && sel("#pa span").textContent === text && rect("#pa").right < 560,
          "Tip " + text,
        );
      }
      frame(650);
      check(Math.abs(rect("#last").height - 2400) < 0.1, "Product zoom");
      for (const [i, n] of [696, 702, 711, 720].entries()) {
        frame(n);
        check(Number(el("end").children[i].style.opacity) === 1, "End " + i);
      }
      frame(785);
      check(opacity(".cta") === 1 && rect(".logo").width === 260, "End");
    });
    console.log("OK: TK, T1, T2, eight taps, both tips, sequence, zoom and end card");
  } finally {
    await browser.close();
  }
}
review().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
