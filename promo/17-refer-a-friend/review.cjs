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
    check(taps.map((v) => v[0]).join() === audio && audio === "126,162,706,766,814", "tap sync");
    check(sel("#end").textContent === "KorzinaВы видите, сколько приглашённыхсделали заказПопробовать кабинет", "end copy");
    check(el("title").innerText.trim() === "Пригласите друга —\nполучите скидку", "title");
    const seen = new Set();
    const tapTargets = [
      [31, 186, 327, 49],
      [15, 616, 360, 74],
      [20, 385, 349, 44],
      [20, 466, 349, 44],
      [20, 582, 349, 44],
    ];
    const peak = [98, 126, 222, 306, 414, 476, 535, 614, 706, 766, 814, 842, 891, 975, 1030];
    const highlights = new Set();
    for (n = 0; n < 1164; n++) {
      frame(n);
      check(shown("#end") === n >= 1074, "end cue");
      check(shown("#scene") === n < 1074, "scene cue");
      if (n >= 1074) {
        for (const [q, a] of [
          [".logo", 1074],
          ["#end strong", 1080],
          ["#end span", 1089],
          [".cta", 1098],
        ]) {
          check(shown(q) === n >= a, q + " cue");
          if (n >= a) within(q, 38);
        }
        if (n >= 1080) check(close(rect(".logo").width, 260), "logo");
        continue;
      }
      const i = starts.findLastIndex((v) => n >= v),
        id = "#" + units[i],
        phoneBox = rect(id);
      check(shown(id), "device");
      const m = new DOMMatrix(getComputedStyle(sel(id)).transform);
      check(m.is2D && !m.b && !m.c && m.a === m.d, "rotation");
      check(sel(id + " .status span").innerText === "9:41", "clock");
      const z = [n < 150 ? [65, 146] : [198, 246], [282, 360], [396, 565], [592, 646], [679, 1069]][i];
      if (n <= z[0] || n >= z[1]) check(close(phoneBox.height, 1500), "base scale");
      if (peak.includes(n)) check(close(phoneBox.height, 2400), "zoom");
      check(shown("#title") === n < 74, "title cue");
      if (shown("#title")) for (const q of ["#gift", "#title span", "#title b"]) within(q, 40);
      const hint = [
        [403, 453, "Друг принял приглашение", 326],
        [684, 810, "Обе суммы задаёт продавец", 156],
        [882, 1047, "Продавец видит статистику акции", 274],
      ].find(([a, b]) => n >= a && n < b);
      if (hint) {
        const [, , label, y] = hint;
        check(sel("#pa span").textContent === label, "label text");
        const r = rect(id + " .viewport");
        const gap = r.y + (y * r.width) / 390 - rect("#pa").bottom;
        check(close(gap, 34), "label gap " + gap);
        within("#pa", 40);
        seen.add(label);
      } else check(!shown("#pa"), "extra label");
      if (n >= 378 && n < 574) {
        const key = n < 453 ? "accepted" : n < 509 ? "ordered" : "issued";
        check(shown("#" + key) && el("friendFocus").dataset.state === key, "friend status");
        if (n >= 405 && n <= 550) {
          within("#friendFocus", 6);
          if (n < 453) check(rect("#pa").bottom + 22 < rect("#friendFocus").top, "history label covers status");
        }
      }
      if (n >= 890 && n <= 1047) {
        within("#figures", 36);
        check(
          shown("#enabled") && shown("#figures") && rect("#figures").top >= rect("#pa").bottom + 32,
          "results obscured",
        );
        const amounts = ["12", "7", "7", "2 100 ₽"];
        const labels = ["Приглашённые", "Состоявшиеся покупки", "Выдано наград", "Использовано"];
        for (const [index, card] of [...document.querySelectorAll(".metric")].entries()) {
          check(
            card.querySelector("b").textContent === amounts[index] &&
              card.querySelector("span").textContent === labels[index],
            "metric " + index,
          );
          if (+card.style.getPropertyValue("--highlight") > 0.98) highlights.add(index);
          check(card.scrollWidth <= card.clientWidth && card.scrollHeight <= card.clientHeight, "metric overflow");
        }
      }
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
      if (n >= 664) {
        const current = [
          [664, "open"],
          [709, "friend"],
          [718, "discount3"],
          [721, "discount30"],
          [724, "discount300"],
          [769, "bonus"],
          [778, "bonus3"],
          [781, "bonus30"],
          [784, "reward"],
          [817, "saving"],
          [832, "enabled"],
        ].findLast(([when]) => when <= n)[1];
        if (n >= 694 && n <= 814) {
          const v = rect(id + " .viewport");
          check(v.y + (v.width * 360) / 390 > rect("#pa").bottom || n >= 810, "covered input");
          check(v.y + (v.width * 626) / 390 < 1920, "activation clipped");
        }

        check(shown("#" + current), "program state " + current);
      }
    }
    check(highlights.size === 4 && seen.size === 3, "missing highlight");
    return { frames: n, highlights: [...highlights], captions: [...seen], clicks: audio };
  }, clicks);
  console.log(result);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
