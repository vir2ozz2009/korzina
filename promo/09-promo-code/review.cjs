const { readFileSync } = require("node:fs");
const studio = require("./studio.cjs");
const audioMarks = readFileSync("music.py", "utf8")
  .match(/^TAPS = \((.+)\)$/m)[1]
  .split(",")
  .map(Number);
studio(async (page) => {
  const result = await page.evaluate((audioMarks) => {
    let n = 0;
    const check = (ok, msg) => {
      if (!ok) throw Error("frame " + n + ": " + msg);
    };
    const near = (x, y) => Math.abs(x - y) < 0.6;
    const box = (id) => el(id).getBoundingClientRect();
    const alpha = (id) => Number(getComputedStyle(el(id)).opacity);
    const visible = (id) => !!el(id).getClientRects().length && alpha(id) > 0;
    const safe = (r) => r.top >= 0 && r.bottom <= 1920 && r.left >= 0 && r.right <= 1080;
    const times = new Map([
      [42, "cart0"],
      [54, "cart5"],
      [66, "cart6"],
      [108, "sList"],
      [122, "sForm"],
      [139, "sCode5"],
      [156, "sName"],
      [171, "sRate"],
      [204, "sMin4"],
      [216, "sAmount"],
      [230, "sWho"],
      [234, "sWho1"],
      [246, "sFirst"],
      [261, "sWhen1"],
      [270, "sDone"],
      [285, "sSummary"],
      [298, "demoCart"],
      [414, "tSummary"],
      [429, "tActive"],
      [438, "tall0"],
      [450, "tall5"],
      [462, "tall6"],
    ]);
    check(document.fonts.check("700 50px Inter", "Сразу на витрине"), "Inter");
    for (const im of document.images) check(im.complete && im.naturalWidth > 0, "image unavailable");
    check(taps.map((e) => e[0]).join() === audioMarks.join(), "audio and tap sequence mismatch");
    check(3 * 160 + 2 * 590 + 210 === 1870 && 1870 * 0.9 === 1683, "discount");
    check(el("title").textContent === "Как вернутьпокупателя?", "question");
    check(sel("#end span").textContent === "Вы решаете, как возвращать покупателей", "closing");
    check(sel(".post p").textContent === "Скидка 10% на первый заказ по промокоду ВЕСНА", "post");
    let cues = new Set(),
      observed = new Set(),
      last;
    for (n = 0; n < 696; n++) {
      frame(n);
      check(visible("title") === (n >= 4 && n < 33), "title interval");
      if (visible("title")) check(safe(box("title")) && el("title").scrollWidth <= 1080, "title fit");
      check((alpha("end") === 1) === n >= 606, "end");
      check(visible("scene") === n < 606, "scene");
      if (n >= 606) {
        const parts = [...el("end").children];
        parts.forEach((node, i) => {
          const start = [606, 612, 621, 630][i];
          check(Number(node.style.opacity) === +(n >= start), "end card timing");
          check(safe(node.getBoundingClientRect()), "end card fit");
        });
        if (n >= 630) {
          let state = parts.map((e) => e.style.cssText).join("|");
          if (last) check(last === state, "moving end card");
          last = state;
        }
        continue;
      }
      if (times.has(n)) check(visible(times.get(n)), "expected " + times.get(n));
      for (const id of ["intro", "seller", "buyer", "publish", "channel"]) {
        if (!visible(id)) continue;
        let m = new DOMMatrix(getComputedStyle(el(id)).transform);
        check(m.is2D && m.b === 0 && m.c === 0 && m.a === m.d, "tilt");
      }
      if (n <= 96 || (n >= 108 && n <= 306) || (n >= 384 && n <= 396) || n >= 558) {
        const d = box(n <= 96 ? "intro" : n >= 558 ? "channel" : "seller");
        check(near(d.top, 300) && near(d.height, 1500) && near(d.x + d.width / 2, 540), "T1");
      }
      if ((n >= 408 && n <= 474) || (n >= 534 && n <= 546)) {
        const a = box("publish"),
          b = box("buyer");
        check(
          near(a.height, 1180) && near(b.height, 1180) && near(b.left - a.right, 40) && safe(a) && safe(b),
          "T2",
        );
      }
      if (n >= 321 && n <= 369) check(near(box("seller").height, 2400), "seller zoom");
      if (n >= 489 && n <= 519) check(near(box("buyer").height, 1888) && box("publish").right < 0, "buyer zoom");
      if (n >= 558) check(safe(sel(".post").getBoundingClientRect()), "Telegram");
      const touch = taps.find(([f]) => n >= f && n < f + 7.2);
      check(!!sel("#ring") === !!touch, "tap interval");
      if (touch) {
        const [at, id, x, y] = touch,
          r = box("ring"),
          pt = local(id, x, y);
        check(safe(r) && near(r.width, 120 - 40 * clamp((n - at) / 4.5)), "tap size and bounds");
        check(near(r.left + r.width / 2, pt[0]) && near(r.top + r.height / 2, pt[1]), "tap coordinates");
        observed.add(at);
      }
      const label = n > 156 && n < 264 ? "Условия задаёте вы" : n > 474 && n < 534 ? "Сразу на витрине" : "";
      check(visible("pa") === !!label, "caption interval");
      if (label) {
        const b = box("pa"),
          y = n < 264 ? local("seller", 190, 139)[1] : local("buyer", 280, 785)[1];
        check(sel("#pa span").textContent === label && safe(b), "caption text and bounds");
        const gap = n < 264 ? y - b.bottom : b.top - y;
        check(gap > 21 && gap < 40, "caption distance");
        cues.add(label);
      }
      if ((n >= 78 && n <= 96) || (n >= 474 && n <= 534)) {
        const id = n < 100 ? "intro" : "buyer",
          r = sel("#" + id + " .amount").getBoundingClientRect();
        check(safe(r) && near(r.right, local(id, 364, 0)[0]), "clipped discounted price");
        check(
          near(sel("#" + id + " .amount em:last-child").getBoundingClientRect().top, r.top + 0.5),
          "rolling total",
        );
      }
    }
    return {
      frames: n,
      stills: Object.values(shots).flat().length,
      taps: observed.size,
      captions: [...cues],
      times: times.size,
    };
  }, audioMarks);
  console.log(result);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
