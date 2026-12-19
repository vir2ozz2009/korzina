const studio = require("./studio.cjs");
const fs = require("node:fs");
const cues = fs
  .readFileSync("music.py", "utf8")
  .match(/TAPS = \(([^)]+)\)/)[1]
  .split(",")
  .map(Number);
studio(async (page) => {
  const result = await page.evaluate((cues) => {
    let n = 0;
    const check = (ok, msg) => {
      if (!ok) throw Error("frame " + n + " " + msg);
    };
    const box = (s) => sel(s).getBoundingClientRect();
    const visible = (s) => box(s).width > 0 && Number(getComputedStyle(sel(s)).opacity) > 0;
    const near = (x, y) => Math.abs(x - y) < 0.65;
    const inside = (s) => {
      const r = box(s);
      check(r.top >= 0 && r.bottom <= 1920 && r.left >= 0 && r.right <= 1080, s + " clipped");
    };
    check(document.fonts.check("700 112px Inter", "любимый товар?"), "Inter");
    check(document.images.length > 20 && [...document.images].every((i) => i.complete && i.naturalWidth), "image");
    for (const s of [...screens, ...sheets])
      check(el(s).naturalWidth === 1170 && Math.abs(el(s).naturalHeight - 2316) < 2, s + " resolution");
    check(taps.map((t) => t[0]).join() === cues.join() && cues.length === 13, "audio");
    check(el("end").textContent === "KorzinaПокупатели возвращаются к вамПопробовать кабинет", "brand copy");
    check(el("title").textContent === "Естьлюбимый товар?", "first question");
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
    for (n = 0; n < 786; n++) {
      frame(n);
      check(visible("#title") === (n >= 4 && n < 33), "opening");
      if (visible("#title")) inside("#title span");
      check(visible("#end") === n >= 696, "end");
      check(visible("#scene") === n < 696, "phone");
      if (n >= 696) {
        for (const [q, start] of [
          [".logo", 696],
          ["#end strong", 702],
          ["#end span", 711],
          [".cta", 720],
        ]) {
          check(visible(q) === n >= start, q + " cue");
          if (n >= start) inside(q);
        }
        if (n >= 702) check(near(box(".logo").width, 260), "logo size");
        continue;
      }
      const move = [96, 276, 663].some((a) => n >= a && n < a + 12);
      const ph = box("#device"),
        v = box("#viewport");
      const matrix = new DOMMatrix(getComputedStyle(el("device")).transform);
      check(matrix.is2D && matrix.b === 0 && matrix.c === 0 && matrix.a === matrix.d, "rotation");
      const zooms = [
        [48, 90],
        [324, 384],
        [629, 662],
      ];
      if (!move && !zooms.some(([a, b]) => n > a && n < b))
        check(near(ph.height, 1500) && near(ph.top, 300) && near(ph.left + ph.width / 2, 540), "position");
      if (zooms.some(([a, b]) => n >= a + 15 && n <= b - 15)) check(near(ph.height, 2400), "scale");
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
    return { frames: n, events: events.size, taps: taps.length, captions: [...marks] };
  }, cues);
  console.log(result);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
