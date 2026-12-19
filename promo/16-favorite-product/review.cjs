const studio = require("./studio.cjs");
const fs = require("node:fs");
const cues = fs
  .readFileSync("music.py", "utf8")
  .match(/TAPS = \(([^)]+)\)/)[1]
  .split(",")
  .map(Number);
studio(async (page) => {
  const result = await page.evaluate((cues) => {
    let k = 0;
    const check = (ok, msg) => {
      if (!ok) throw Error("frame " + k + " " + msg);
    };
    const box = (s) => sel(s).getBoundingClientRect();
    const visible = (s) => box(s).width > 0 && Number(getComputedStyle(sel(s)).opacity) > 0;
    const near = (x, y) => Math.abs(x - y) < 0.65;
    const inside = (s) => {
      const r = box(s);
      check(r.top >= 0 && r.bottom <= 1920 && r.left >= 0 && r.right <= 1080, s + " clipped");
    };
    check(document.fonts.check("700 112px Inter", "Любимый товар"), "Inter");
    check(document.images.length > 20 && [...document.images].every((i) => i.complete && i.naturalWidth), "image");
    for (const s of [...screens, ...sheets])
      check(el(s).naturalWidth === 1170 && Math.abs(el(s).naturalHeight - 2316) < 2, s + " resolution");
    check(taps.map((t) => outputFrame(t[0])).join() === cues.join() && cues.length === 13, "audio");
    check(el("end").textContent === "KorzinaПокупатели возвращаются к вамПопробовать кабинет", "brand copy");
    check(
      sel("#title strong").textContent === "Любимый товар" && sel("#title span").textContent === "со скидкой",
      "opening copy",
    );
    check(sel("#mark svg.lucide-star") && el("benefit").textContent === "−20%", "star and discount");
    check(sel(".status span").textContent === "9:41", "clock");
    const events = new Map([
      [36, "hero"],
      [108, "start"],
      [134, "pick"],
      [161, "type7"],
      [200, "confirm"],
      [249, "success"],
      [288, "s10"],
      [303, "s20"],
      [411, "sscope"],
      [441, "sproducts"],
      [453, "sgranola"],
      [471, "smilk"],
      [516, "spicks"],
      [525, "sexpand"],
      [546, "sconfig"],
      [549, "sweek"],
      [585, "sterm"],
      [633, "ssummary"],
      [675, "cart"],
    ]);
    const marks = new Set();
    let savingsHold = 0,
      repeatHold = 0,
      cartHold = 0,
      favoriteHold = 0;
    for (k = 0; k < 1176; k++) {
      const n = uiFrame(k);
      frame(k);
      check(visible("#title") === k < 78, "opening");
      if (k <= 66) {
        inside("#mark");
        inside("#title strong");
        inside("#title span");
      }
      check(visible("#end") === k >= 1086, "end");
      check(visible("#scene") === (k >= 66 && k < 1086), "phone");
      if (k >= 1086) {
        for (const [q, start] of [
          [".logo", 1086],
          ["#end strong", 1092],
          ["#end span", 1101],
          [".cta", 1110],
        ]) {
          check(visible(q) === k >= start, q + " cue");
          if (k >= start) inside(q);
        }
        if (k >= 1092) check(near(box(".logo").width, 260), "logo size");
        continue;
      }
      if (k < 78) continue;
      for (const [id, from, to] of [
        ["favorite", 102, 203],
        ["benefit", 125, 203],
        ["chosen", 378, 508],
        ["priceChange", 384, 504],
        ["repeat", 957, 1066],
        ["receipt", 931, 1077],
        ["saving", 937, 1077],
      ]) {
        const q = "#" + id;
        check(visible(q) === (k > from && k < to), q + " window");
        if (visible(q)) inside(q);
      }
      if (k >= 136 && k <= 193) {
        check(
          visible("#hero") && box("#benefit").left > box("#favorite").right + 27 && el("benefit").style.opacity === "1",
          "favorite discount",
        );
        favoriteHold++;
      }
      if (k >= 946 && k <= 1064) {
        check(
          visible("#cart") &&
            el("saving").style.opacity === "1" &&
            box("#saving").top > box("#receipt").top &&
            box("#saving").bottom < box("#receipt").bottom,
          "cart discount",
        );
        cartHold++;
      }
      if (k >= 413 && k <= 494) {
        check(
          visible("#success") && el("priceChange").style.opacity === "1" && el("economy").style.opacity === "1",
          "choice close-up",
        );
        check(
          box("#priceChange").top - box("#chosen").bottom > 42 && box("#oldPrice").right < box("#newPrice").left,
          "price layout",
        );
        for (const id of ["oldPrice", "newPrice", "economy"]) {
          inside("#" + id);
        }
        check(
          el("oldPrice").textContent === "450 ₽" &&
            el("newPrice").textContent === "360 ₽" &&
            el("economy").textContent === "Экономия 90 ₽ (20%)",
          "savings",
        );
        check(450 - 360 === 90 && (450 - 360) / 450 === 0.2, "price difference");
        savingsHold++;
      }
      if (k >= 968 && k <= 1057) {
        check(
          visible("#cart") && el("repeat").style.opacity === "1" && el("saving").style.opacity === "1",
          "repeat purchase hold",
        );
        check(
          box("#receipt").top - box("#repeat").bottom > 65 &&
            box("#repeat").top > box("#cart").top + (box("#cart").width * 325) / 390,
          "cart text clearance",
        );
        check(
          el("repeat").innerText.replace(/\s+/g, " ").trim() === "Клиент чаще покупает любимый товар",
          "cart message",
        );
        repeatHold++;
      }
      const move = [96, 276, 663].some((a) => n >= a && n < a + 12);
      const ph = box("#device"),
        v = box("#viewport");
      const matrix = new DOMMatrix(getComputedStyle(el("device")).transform);
      check(matrix.is2D && matrix.b === 0 && matrix.c === 0 && matrix.a === matrix.d, "rotation");
      const zooms = [
        [92, 211],
        [375, 511],
        [564, 624],
        [869, 902],
        [929, 1079],
      ];
      if (!move && !zooms.some(([a, b]) => k > a && k < b))
        check(near(ph.height, 1500) && near(ph.top, 300) && near(ph.left + ph.width / 2, 540), "position");
      if (zooms.some(([a, b]) => k >= a + 15 && k <= b - 15)) check(near(ph.height, 2400), "scale");
      check(visible("#depart") === move, "vertical change");
      check(visible("#pan") === (n > 525 && n < 546), "scroll");
      check(visible("#modal") === ((n > 429 && n < 516) || (n > 621 && n < 663)), "sheet");
      if (events.has(n)) {
        const q = "#" + events.get(n);
        check(visible(q) && near(box(q).left, v.left) && near(box(q).top, v.top), q);
      }
      const mark = hints.find(([a, b]) => n > a && n < b);
      check(visible("#pa") === !!mark, "tooltip");
      if (mark) {
        inside("#pa");
        check(sel("#pa span").textContent === mark[2], "caption");
        marks.add(mark[2]);
        const r = box("#pa"),
          top = v.top + (v.width / 390) * mark[4];
        check(Math.abs((mark[5] ? r.bottom : r.top) - top) <= 40, "tip offset");
      }
      const tap = taps.find(([at]) => n >= at && n < at + 7);
      check(ring.isConnected === !!tap, "tap visibility");
      if (tap) {
        const r = box("#ring"),
          [at, x, y] = tap;
        check(
          near(r.left + r.width / 2, v.left + (x * v.width) / 390) &&
            near(r.top + r.height / 2, v.top + (y * v.height) / 772),
          "tap alignment",
        );
        if (at === n) check(near(r.width, 120), "tap width");
        if (mark) {
          const pa = box("#pa");
          check(pa.top > r.bottom || pa.bottom < r.top || pa.left > r.right || pa.right < r.left, "occluded tap");
        }
      }
    }
    check(marks.size === 3, "captions count");
    check(favoriteHold >= 57 && cartHold >= 118 && savingsHold >= 81 && repeatHold >= 89, "read time");
    return {
      frames: k,
      favoriteHold,
      savingsHold,
      cartHold,
      repeatHold,
      events: events.size,
      taps: taps.length,
      captions: [...marks],
    };
  }, cues);
  console.log(result);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
