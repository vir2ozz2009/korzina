const assert = require("node:assert/strict");
const fs = require("node:fs");
const studio = require("./studio.cjs");

studio(async (page) => {
  const audio = fs.readFileSync("music.py", "utf8");
  const cue = audio
    .match(/TAPS = \(([^)]+)\)/)[1]
    .split(",")
    .map(Number);
  assert(audio.includes("play(9.5,bell"));
  console.log(
    await page.evaluate((cue) => {
      const rect = (q) => sel(q).getBoundingClientRect();
      const visible = (q) => !!sel(q) && rect(q).width > 0 && +getComputedStyle(sel(q)).opacity > 0;
      const close = (a, b) => Math.abs(a - b) < 0.15;
      const seen = new Set();
      let n;
      const check = (ok, msg) => {
        if (!ok) throw Error(n + ": " + msg);
      };
      const inside = (q) => {
        const r = rect(q);
        check(r.top >= 0 && r.bottom <= 1920 && r.left >= 0 && r.right <= 1080, q + " out of frame");
      };
      check(innerWidth === 1080 && innerHeight === 1920 && devicePixelRatio === 1, "viewport");
      check(JSON.stringify(taps.map((t) => t[0])) === JSON.stringify(cue), "sound markers");
      check(
        [...document.images].every((i) => i.complete && i.naturalWidth > 0),
        "image files",
      );
      check(el("title").textContent === "Нет товара?Без звонков", "opening title");
      check(sel("#end span").textContent === "Всё решается в паре касаний", "closing line");
      check(sel(".cta").textContent === "Попробовать кабинет", "CTA");
      for (n = 0; n < 786; n++) {
        frame(n);
        check(visible("#end") === n >= 696, "end");
        check(visible("#title") === (n >= 64 && n < 93), "title timing");
        if (n >= 696) {
          [...el("end").children].forEach((e, i) => {
            check(+e.style.opacity > 0 === n >= [696, 702, 711, 720][i], "mark sequence");
            const r = e.getBoundingClientRect();
            check(r.left >= 0 && r.right <= 1080 && r.bottom < 1920, "closing card bounds");
          });
          continue;
        }
        if (n < 96 || (n >= 108 && n < 270) || (n >= 285 && n <= 366) || (n >= 426 && n < 452)) {
          const id = n < 96 ? "#call" : n < 270 ? "#pack" : "#notice";
          const r = rect(id);
          check(close(r.height, 1500) && close(r.top, 300) && close(r.left + r.width / 2, 540), "T1");
        }
        if (n >= 108 && n < 270) {
          const id = n < 129 ? "menu" : n < 165 ? "picker" : n < 201 ? "draft" : "sent";
          check(visible("#" + id), "seller state " + id);
          check(!(visible("#menu") && visible("#draft")), "no competing totals");
        }
        if (n >= 285 && n <= 306) check(visible("#alerts"), "alert");
        if (n >= 320 && n < 452) {
          const id = n < 351 ? "proposal" : n < 360 ? "pending" : "accepted";
          check(visible("#" + id), "buyer state " + id);
          if (n >= 381 && n <= 411) check(close(rect("#notice").height, 2400), "zoom");
          if (n >= 360) {
            const r = rect("#accepted");
            const k = r.width / 390;
            check(r.left + 20 * k > 0 && r.left + 365 * k < 1080 && r.top + 616 * k < 1920, "new total visible");
          }
        }
        if (n >= 468) {
          check(close(rect("#seller").height, 1180) && close(rect("#buyer").height, 1180), "T2");
          check(close(rect("#buyer").left - rect("#seller").right, 40), "gap");
          inside("#buyer");
          inside("#seller");
          check(visible("#buyer" + (n < 474 ? 0 : n < 558 ? 1 : 2)), "customer conversation");
          check(visible("#seller" + (n < 474 ? 0 : n < 552 ? 1 : 2)), "seller conversation");
          check(visible("#reply") === (n >= 516 && n < 552), "typing");
          if (visible("#reply")) seen.add(el("letters").style.top);
        }
        const event = taps.find(([start]) => n >= start && n < start + 7.2);
        check(!!sel("#ring") === !!event, "tap");
        if (event) {
          const [at, id, x, y] = event,
            r = rect("#ring"),
            g = rect("#" + id + " .glass");
          check(
            close(r.left + r.width / 2, g.left + x * scale) && close(r.top + r.height / 2, g.top + y * scale),
            "tap alignment",
          );
          check(close(r.width, 120 - 40 * clamp((n - at) / 4.5)), "diameter");
          inside("#ring");
        }
        const l = n > 348 && n < 396 ? "Замена — одно касание" : n > 474 && n < 558 ? "Чат прямо в заказе" : "";
        check(visible("#pa") === !!l, "caption timing");
        if (l) {
          inside("#pa");
          check(sel("#pa span").innerText === l && rect("#pa").height <= 125, "caption");
          const b = rect(n < 396 ? "#notice .glass" : "#buyer .glass"),
            ratio = b.width / 390;
          const gap = n < 396 ? rect("#pa").top - b.top - 306.1 * ratio : b.top + 239.4 * ratio - rect("#pa").bottom;
          check(gap >= 22 && gap <= 40, "pointer");
          if (n >= 360 && n < 396) check(rect("#pa").bottom < b.top + 559 * ratio, "price unobscured");
        }
      }
      check(seen.size === 20, "typing frames");
      return { frames: n, taps: cue.length, letters: seen.size };
    }, cue),
  );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
