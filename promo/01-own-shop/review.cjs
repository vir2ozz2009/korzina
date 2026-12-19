const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
async function review() {
  fs.writeFileSync("frames/targets.js", "const targets=" + fs.readFileSync("frames/targets.json", "utf8"));
  const browser = await chromium.launch({
    args: process.env.PROMO_SINGLE ? ["--single-process", "--disable-gpu"] : [],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.goto("file://" + path.resolve("film.html"));
    const summary = await page.evaluate(async () => {
      frame(0);
      await Promise.all(Array.from(document.images, (x) => x.decode()));
      await document.fonts.ready;
      const box = (id) => el(id).getBoundingClientRect();
      const on = (id) => getComputedStyle(el(id)).display !== "none";
      const alpha = (id) => Number(el(id).style.opacity);
      const tapped = [],
        notes = new Set();
      for (let i = 0; i < 1110; i++) {
        frame(i);
        const check = (v, label) => {
          if (!v) throw Error(label + " at frame " + i);
        };
        check(document.querySelectorAll(".phone").length === 1, "one phone");
        check(alpha("end") === Number(i >= 1020), "final");
        if (i >= 1020) {
          Array.from(el("end").children).forEach((e, j) =>
            check(Number(e.style.opacity) === Number(i >= 1020 + [0, 6, 15, 24][j]), "end sequence"),
          );
          continue;
        }
        if (ring.isConnected && Math.abs(Number(ring.style.opacity) - 0.6) < 0.01 && box("ring").width > 119)
          tapped.push(i);
        if (alpha("pa") > 0) {
          const r = box("pa");
          notes.add(el("caption").innerText);
          check(r.left >= 0 && r.right <= 1080 && r.top >= 0 && r.bottom <= 1920, "caption bounds");
          check(r.height < 225, "caption lines");
        }
        if (i === 225)
          check(
            el("card").innerText.includes("marina.korzina.app") &&
              el("caption").innerText.includes("вашим именем"),
            "shop",
          );
        if (i === 579) check(el("caption").innerText.includes("продавцу о новом заказе"), "recipient");
        if (i === 775)
          check(
            alpha("when") === 1 &&
              el("caption").innerText.includes("самовывоз") &&
              box("when").bottom < box("pa").top,
            "delivery time",
          );
        if (i === 161) check(el("count").textContent === "23", "messages");
        if (i === 434) check(on("sumboth") && !on("cart"), "cart total");
        if (i === 510) check(on("done"), "confirmation");
        if (i === 579)
          check(el("count").textContent === "1" && alpha("bill") === 1 && alpha("expand") === 0, "bot");
        if (i === 636) {
          const r = box("openOrder"),
            p = box("ring");
          check(
            Math.abs(r.x + r.width / 2 - p.x - p.width / 2) < r.width / 2 &&
              Math.abs(r.y + r.height / 2 - p.y - p.height / 2) < r.height / 2,
            "open order",
          );
        }
        if (i >= 657 && i < 912) check(on("seller") && on("accepted") === i >= 864, "accept order");
        if (i >= 955 && i < 1011) check(alpha("answer") === 1 && alpha("result") === 1, "result");
      }
      if (notes.size !== 7 || tapped.join() !== "162,303,390,411,435,471,636,861")
        throw Error(tapped + " captions " + notes.size);
      return { tapped, notes: [...notes] };
    });
    console.log(summary);
  } finally {
    await browser.close();
  }
}
review().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
