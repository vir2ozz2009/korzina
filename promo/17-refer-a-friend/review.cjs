const fs = require("node:fs");
const studio = require("./studio.cjs");
const clicks = fs
  .readFileSync("music.py", "utf8")
  .match(/TAPS = \(([^)]+)\)/)[1]
  .replaceAll(/\s/g, "");
studio(async (page) => {
  const result = await page.evaluate((audio) => {
    let n = 0;
    const check = (ok, what) => {
      if (!ok) throw Error(n + " " + what);
    };
    const rect = (q) => sel(q).getBoundingClientRect();
    const shown = (q) => !!sel(q) && rect(q).width > 0 && +getComputedStyle(sel(q)).opacity > 0;
    const close = (a, b) => Math.abs(a - b) < 0.75;
    function within(q, pad = 0) {
      const r = rect(q);
      check(r.left >= pad && r.right <= 1080 - pad && r.top >= 0 && r.bottom <= 1920, q + " outside frame");
    }
    for (const s of screens) check(el(s).naturalWidth === 1170 && el(s).naturalHeight === 2304, s + " dimensions");
    check(document.fonts.check("700 112px Inter", "советуют вас"), "Inter");
    check(taps.map((v) => v[0]).join() === audio && audio === "18,54,420,456,492", "tap sync");
    check(sel("#end").textContent === "KorzinaНовые покупатели приходят самиПопробовать кабинет", "end copy");
    check(el("title").innerText === "Покупатели\nсоветуют вас", "title");
    const seen = new Set();
    const tapTargets = [
      [31, 183, 329, 52],
      [15, 616, 360, 74],
      [20, 385, 349, 44],
      [20, 466, 349, 44],
      [20, 582, 349, 44],
    ];
    const peak = [114, 235, 345, 520];
    for (n = 0; n < 636; n++) {
      frame(n);
      check(shown("#end") === n >= 546, "end cue");
      check(shown("#scene") === n < 546, "stage cue");
      if (n >= 546) {
        for (const [q, a] of [
          [".logo", 546],
          ["#end strong", 552],
          ["#end span", 561],
          [".cta", 570],
        ]) {
          check(shown(q) === n >= a, q + " cue");
          if (n >= a) within(q, 38);
        }
        if (n >= 552) check(close(rect(".logo").width, 260), "logo");
        continue;
      }
      const i = starts.findLastIndex((v) => n >= v),
        id = "#" + units[i],
        phoneBox = rect(id);
      check(shown(id), "device");
      const m = new DOMMatrix(getComputedStyle(sel(id)).transform);
      check(m.is2D && !m.b && !m.c && m.a === m.d, "rotation");
      check(sel(id + " .status span").innerText === "9:41", "clock");
      const z = [
        [90, 138],
        [210, 288],
        [324, 378],
        [504, 540],
      ][i];
      if (n <= z[0] || n >= z[1]) check(close(phoneBox.height, 1500), "base scale");
      if (peak.includes(n)) check(close(phoneBox.height, 2400), "zoom");
      check(shown("#title") === (n >= 154 && n < 183), "title cue");
      if (shown("#title")) within("#title span", 40);
      if ((n >= 210 && n < 288) || (n >= 324 && n < 378)) {
        const label = n < 300 ? "Скидка другу" : "Награда пригласившему";
        check(sel("#pa span").textContent === label, "label text");
        const r = rect(id + " .viewport"),
          b = rect("#pa");
        const gap = n < 300 ? r.y + (219 * r.width) / 390 - b.bottom : b.top - r.y - (249 * r.width) / 390;
        check(close(gap, 34), "label gap " + gap);
        within("#pa", 40);
        seen.add(label);
      } else check(!shown("#pa"), "extra label");
      const j = taps.findIndex(([k]) => k === n);
      if (j !== -1) {
        const v = rect(id + " .viewport"),
          b = rect("#ring");
        const t = j === 1 ? rect("#recipient") : null;
        let [x, y, w, h] = tapTargets[j];
        x = v.x + x * scale;
        y = v.y + y * scale;
        w *= scale;
        h *= scale;
        if (t) {
          x = t.x;
          y = t.y;
          w = t.width;
          h = t.height;
        }
        check(
          close(b.width, 120) && b.x + 60 >= x && b.x + 60 <= x + w && b.y + 60 >= y && b.y + 60 <= y + h,
          "missed target " + j,
        );
      }
      if (n === 57) check(el("recipient").classList.contains("checked"), "recipient");
      if (n === 114) within("#post", 14);
      if (n >= 396) {
        const current = n < 423 ? "open" : n < 459 ? "friend" : n < 495 ? "reward" : n < 510 ? "saving" : "enabled";
        check(shown("#" + current), "program state " + current);
      }
    }
    return { frames: n, captions: [...seen], clicks: audio };
  }, clicks);
  console.log(result);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
