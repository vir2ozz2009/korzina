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
      [123, "sList"],
      [144, "sForm"],
      [168, "sCode5"],
      [186, "sName"],
      [217, "sRate"],
      [280, "sMin4"],
      [306, "sAmount"],
      [340, "sWho"],
      [357, "sWho1"],
      [379, "sFirst"],
      [418, "sWhen1"],
      [465, "sDone"],
      [522, "sSummary"],
      [550, "sSummary"],
      [564, "demoCart"],
      [615, "demoCart"],
      [658, "demoCart"],
      [672, "sSummary"],
      [741, "sSummary"],
      [756, "sActive"],
      [780, "tActive"],
      [810, "tall0"],
      [822, "tall5"],
      [834, "tall6"],
    ]);
    check(document.fonts.check("700 50px Inter", "Сразу на витрине"), "Inter");
    for (const im of document.images) check(im.complete && im.naturalWidth > 0, "image unavailable");
    check(taps.map((e) => e[0]).join() === audioMarks.join(), "audio and tap sequence mismatch");
    check(
      sel("#buyer .amount s").textContent === "1 870 ₽" &&
        sel("#buyer .amount em:last-child").textContent === "1 683 ₽",
      "cart totals",
    );
    check(3 * 160 + 2 * 590 + 210 === 1870 && 1870 * 0.9 === 1683, "discount");
    check(el("title").textContent === "Как вернутьпокупателя?", "question");
    check(sel("#end span").textContent === "Вы решаете, как возвращать покупателей", "closing");
    check(sel(".post p").textContent === "Скидка 10% на первый заказ по промокоду ВЕСНА", "post");
    let cues = new Set(),
      observed = new Set(),
      last;
    for (n = 0; n < 1068; n++) {
      frame(n);
      check(visible("title") === (n >= 4 && n < 33), "title interval");
      if (visible("title")) check(safe(box("title")) && el("title").scrollWidth <= 1080, "title fit");
      check((alpha("end") === 1) === n >= 978, "end");
      check(visible("scene") === n < 978, "scene");
      if (n >= 978) {
        const parts = [...el("end").children];
        parts.forEach((node, i) => {
          const start = [978, 984, 993, 1002][i];
          check(Number(node.style.opacity) === +(n >= start), "end card timing");
          check(safe(node.getBoundingClientRect()), "end card fit");
        });
        if (n >= 1002) {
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
      if (n <= 96 || (n >= 108 && n <= 574) || (n >= 650 && n <= 768) || n >= 930) {
        const d = box(n <= 96 ? "intro" : n >= 930 ? "channel" : "seller");
        check(near(d.top, 300) && near(d.height, 1500) && near(d.x + d.width / 2, 540), "T1");
      }
      if ((n >= 780 && n <= 846) || (n >= 906 && n <= 918)) {
        const a = box("publish"),
          b = box("buyer");
        check(
          near(a.height, 1180) && near(b.height, 1180) && near(b.left - a.right, 40) && safe(a) && safe(b),
          "T2",
        );
      }
      if (n >= 589 && n <= 635) check(near(box("seller").height, 2400), "seller zoom");
      if (n >= 861 && n <= 891) check(near(box("buyer").height, 1888) && box("publish").right < 0, "buyer zoom");
      if (n >= 930) check(safe(sel(".post").getBoundingClientRect()), "Telegram");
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
      const step = steps.findIndex(([start, stop]) => n > start && n < stop);
      check(visible("guide") === (step !== -1), "preview guidance timing");
      if (n >= 496 && n < 744) {
        check(visible("sSummary") && !visible("sActive") && !visible("buyer"), "summary before publication");
        check(visible("demoCart") === (n >= 553 && n < 672), "return from preview");
      }
      if (n >= 756 && n < 768) check(visible("sActive") && !visible("buyer"), "published before buyer enters");
      if (step !== -1) {
        const [start, stop, tip, question, answer, target] = steps[step];
        const b = box("guide");
        const label = sel("#guide .choice");
        check(
          safe(b) && near(b.left + b.width / 2, 540) && near(b.bottom + 28, local("seller", 195, tip)[1]),
          "preview guide placement",
        );
        check(
          label.textContent === question + answer && label.getBoundingClientRect().right <= b.right - 26,
          "guide text fit",
        );
        check(stop - start >= 50, "guide too short");
        if (alpha("guide") === 1) cues.add(question + " " + answer);
        if (target) {
          const r = box("highlight");
          check(
            visible("highlight") && safe(r) && near((r.top + r.bottom) / 2, local("seller", 195, target)[1]),
            "button focus",
          );
          check(b.bottom + 22 < r.top, "target hidden");
          check(shade.style.clipPath !== "", "spotlight");
        } else {
          check(
            b.bottom + 22 < local("seller", 195, 497)[1] && local("seller", 369, 699)[1] < 1920,
            "preview amount visible",
          );
        }
      }
      if (n === 658)
        check(
          visible("highlight") &&
            near(box("highlight").left + box("highlight").width / 2, local("seller", 25, 119)[0]),
          "back focus",
        );
      const form = n > 131 && n < 450,
        price = n > 846 && n < 906;
      check(visible("terms") === form, "seller caption interval");
      check(visible("pa") === price, "buyer caption interval");
      if (form) {
        const b = box("terms"),
          y = local("seller", 195, 139)[1];
        check(safe(b) && near(b.left + b.width / 2, 540) && near(y - b.bottom, 28), "seller caption placement");
        check(b.bottom + 22 < local("seller", 195, 160)[1], "offer hidden");
        const visibleQuestions = lines.filter((row) => Number(row.style.opacity) > 0);
        check(visibleQuestions.length <= 1, "questions overlap");
        for (const row of visibleQuestions) {
          const r = row.getBoundingClientRect();
          check(
            r.right <= b.right - 25 && r.top >= b.top - 0.01 && r.bottom <= b.bottom + 0.01,
            "seller text overflow",
          );
          if (Number(row.style.opacity) === 1) cues.add(row.textContent);
        }
      }
      if (price) {
        const b = box("pa"),
          y = local("buyer", 280, 785)[1];
        check(sel("#pa span").textContent === "Сразу на витрине" && safe(b), "caption text and bounds");
        check(b.top - y > 21 && b.top - y < 40, "caption distance");
        cues.add(sel("#pa span").textContent);
      }
      if ((n >= 78 && n <= 96) || (n >= 846 && n <= 906)) {
        const id = n < 100 ? "intro" : "buyer",
          r = sel("#" + id + " .amount").getBoundingClientRect();
        check(safe(r) && near(r.right, local(id, 364, 0)[0]), "clipped discounted price");
        check(
          near(sel("#" + id + " .amount em:last-child").getBoundingClientRect().top, r.top + 0.5),
          "rolling total",
        );
      }
    }
    check(cues.size === 9, "five settings, preview through approval, then result");
    check(observed.size === 13, "13 taps");
    check(
      choices.slice(1).every(([f], i) => (choices[i + 2]?.[0] ?? 450) - f >= 60),
      "seller cue duration",
    );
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
