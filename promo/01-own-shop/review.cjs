const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

async function review() {
  fs.writeFileSync("frames/targets.js", "const targets=" + fs.readFileSync("frames/targets.json", "utf8"));
  const browser = await chromium.launch({
    args: process.env.PROMO_SINGLE ? ["--single-process", "--disable-gpu"] : [],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1080, height: 1920 },
    });
    await page.goto("file://" + path.resolve("film.html"));
    const summary = await page.evaluate(async () => {
      await Promise.all(Array.from(document.images, (x) => x.decode()));
      await document.fonts.ready;
      const chat = !!el("stream");
      const n = chat ? 606 : 456;
      const box = (id) => el(id).getBoundingClientRect();
      const on = (id) => getComputedStyle(el(id)).display !== "none";
      const alpha = (id) => Number(el(id).style.opacity);
      const tapped = [],
        notes = [],
        titles = [];
      for (let i = 0; i < n; i++) {
        frame(i);
        const check = (v, label) => {
          if (!v) throw Error(label + " at frame " + i);
        };
        check(document.querySelectorAll(".phone").length === 1, "one phone");
        check(alpha("end") === Number(i >= n - 90), "final");
        if (i >= n - 90) {
          Array.from(el("end").children).forEach((e, j) =>
            check(Number(e.style.opacity) === Number(i >= n - 90 + [0, 6, 15, 24][j]), "end sequence"),
          );
          continue;
        }
        if (el("ring") && Math.abs(Number(ring.style.opacity) - 0.6) < 0.01 && box("ring").width > 119)
          tapped.push(i);
        if (alpha("title") > 0) {
          titles.push(i);
          check(box("title").height < 280, "two lines");
        }
        if (alpha("pa") > 0) {
          notes.push(i);
          check(box("pa").left > 0 && box("pa").right < 1080, "caption");
        }
        if (chat) {
          if (i === 139) {
            check(rows.length === 23 && el("count").textContent === "23", "count");
            const rects = rows.map((r) => r.getBoundingClientRect());
            rects.forEach((r, j) => {
              check(
                r.top >= box("stream").top &&
                  r.bottom <= box("stream").bottom &&
                  r.right <= box("stream").right,
                "clipping " + j,
              );
              for (const b of rects.slice(j + 1))
                check(r.bottom <= b.top || r.right <= b.left || b.right <= r.left, "message overlap");
            });
          }
          if (i === 175)
            check(rows.every((r) => Number(r.style.opacity) === 0) && alpha("card") === 1, "store");
          if (i === 261 || i === 444) check(Math.abs(box("mobile").height - 2400) < 1, "zoom");
          if (i === 297 || i === 315) check(on("copy"), "flight");
          if (i === 325) check(on("sumboth"), "total");
          if (i === 396) check(el("count").textContent === "1", "single order");
          if (i === 442) check(on("seller"), "seller");
          if (i === 506) check(!on("both") && sel(".web").style.opacity === "1", "web");
        } else {
          if (i === 60 || i === 96) check(box("register").bottom < box("install").top, "two obstacles");
          if (i === 125 || i === 143)
            check(el(i === 125 ? "install" : "register").style.getPropertyValue("--ink") === "1", "line");
          if (i === 154) check(box("install").top >= 1920 && box("register").bottom <= 0, "clear");
          if (i === 189) check(on("copy"), "milk");
          if (i === 217) check(on("cart") && !on("success"), "guest");
          if (i === 260) check(on("success") && !on("linked"), "signed in");
          check(on("done") === i >= 312, "confirmation");
        }
      }
      const want = chat ? [144, 204, 288, 306, 330, 342, 408] : [180, 204, 228, 300];
      if (String(tapped) !== String(want) || notes.length < 35 || titles.length !== 29)
        throw Error(JSON.stringify({ tapped, notes, titles }));
      return {
        frames: n,
        tapped,
        caption: [notes[0], notes.at(-1)],
        title: [titles[0], titles.at(-1)],
      };
    });
    console.log(summary);
  } finally {
    await browser.close();
  }
}
review().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
