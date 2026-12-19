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
    check(document.fonts.check("700 99px Inter", "получите скидку"), "Inter");
    check(taps.map((v) => v[0]).join() === audio && audio === "126,162,510,570,618", "tap sync");
    check(sel("#end").textContent === "KorzinaНовые покупатели приходят самиПопробовать кабинет", "end copy");
    check(el("title").innerText.trim() === "Пригласите друга —\nполучите скидку", "title");
    const seen = new Set();
    const tapTargets = [
      [31, 246, 327, 49],
      [15, 616, 360, 74],
      [20, 385, 349, 44],
      [20, 466, 349, 44],
      [20, 582, 349, 44],
    ];
    const peak = [98, 126, 222, 306, 427, 516, 570, 618, 645, 691, 746, 782];
    for (n = 0; n < 900; n++) {
      frame(n);
      check(shown("#end") === n >= 810, "end cue");
      check(shown("#scene") === n < 810, "stage cue");
      if (n >= 810) {
        for (const [q, a] of [
          [".logo", 810],
          ["#end strong", 816],
          ["#end span", 825],
          [".cta", 834],
        ]) {
          check(shown(q) === n >= a, q + " cue");
          if (n >= a) within(q, 38);
        }
        if (n >= 816) check(close(rect(".logo").width, 260), "logo");
        continue;
      }
      const i = starts.findLastIndex((v) => n >= v),
        id = "#" + units[i],
        phoneBox = rect(id);
      check(shown(id), "device");
      const m = new DOMMatrix(getComputedStyle(sel(id)).transform);
      check(m.is2D && !m.b && !m.c && m.a === m.d, "rotation");
      check(sel(id + " .status span").innerText === "9:41", "clock");
      const z = [n < 150 ? [65, 146] : [198, 246], [282, 360], [396, 450], [483, 804]][i];
      if (n <= z[0] || n >= z[1]) check(close(phoneBox.height, 1500), "base scale");
      if (peak.includes(n)) check(close(phoneBox.height, 2400), "zoom");
      check(shown("#title") === n < 74, "title cue");
      if (shown("#title")) for (const q of ["#gift", "#title span", "#title b"]) within(q, 40);
      if ((n >= 396 && n < 450) || (n >= 488 && n < 614) || (n >= 684 && n < 783)) {
        const label =
          n < 450 ? "Награда пригласившему" : n < 614 ? "Обе суммы задаёт продавец" : "Продавец видит статистику акции";
        check(sel("#pa span").textContent === label, "label text");
        const r = rect(id + " .viewport"),
          b = rect("#pa");
        const gap =
          n < 450 ? b.top - r.y - (249 * r.width) / 390 : r.y + ((n < 614 ? 156 : 345) * r.width) / 390 - b.bottom;
        check(close(gap, 34), "label gap " + gap);
        within("#pa", 40);
        if (n >= 684) {
          check(r.y + (644 * r.width) / 390 < 1920, "results cropped");
          check(shown("#enabled") && r.y + (350 * r.width) / 390 > b.bottom, "results covered");
        }
        seen.add(label);
      } else check(!shown("#pa"), "extra label");
      const j = taps.findIndex(([k]) => k === n);
      if (j !== -1) {
        const v = rect(id + " .viewport"),
          b = rect("#ring");
        const t = j === 1 ? rect("#recipient") : null;
        const scale = v.width / 390;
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
      if (n === 165) check(el("recipient").classList.contains("checked"), "recipient");
      if (n === 222) within("#post", 14);
      if (n >= 468) {
        const current = [
          [468, "open"],
          [513, "friend"],
          [522, "discount3"],
          [525, "discount30"],
          [528, "discount300"],
          [573, "bonus"],
          [582, "bonus3"],
          [585, "bonus30"],
          [588, "reward"],
          [621, "saving"],
          [636, "enabled"],
        ].findLast(([when]) => when <= n)[1];
        if (n >= 498 && n <= 618) {
          const v = rect(id + " .viewport");
          check(v.y + (v.width * 360) / 390 > rect("#pa").bottom || n >= 614, "covered input");
          check(v.y + (v.width * 626) / 390 < 1920, "activation clipped");
        }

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
