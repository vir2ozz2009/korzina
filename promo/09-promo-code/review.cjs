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
      [137, "sList"],
      [158, "sForm"],
      [182, "sCode5"],
      [200, "sName"],
      [231, "sRate"],
      [292, "sMin4"],
      [323, "sAmount"],
      [354, "sWho"],
      [367, "sWho1"],
      [378, "sWho2"],
      [412, "sFirst"],
      [449, "sWhen1"],
      [502, "sDone"],
      [556, "sSummary"],
      [586, "sSummary"],
      [600, "demoCart"],
      [646, "demoCart"],
      [694, "demoCart"],
      [708, "sSummary"],
      [777, "sSummary"],
      [798, "sActive"],
      [870, "sActive"],
      [893, "msg0"],
      [921, "writing"],
      [954, "msg4"],
      [990, "msgConfirm"],
      [1018, "note"],
      [1090, "note"],
      [1137, "cart0"],
      [1168, "cart5"],
      [1172, "cart6"],
      [1248, "cart6"],
    ]);
    check(document.fonts.check("700 50px Inter", "Промокод"), "Inter");
    for (const im of document.images) check(im.complete && im.naturalWidth > 0, "image unavailable");
    check(taps.map((e) => e[0]).join() === audioMarks.join(), "tap vs audio");
    check(
      sel("#buyer .amount s").textContent === "1 870 ₽" &&
        sel("#buyer .amount em:last-child").textContent === "1 683 ₽",
      "cart totals",
    );
    check(3 * 160 + 2 * 590 + 210 === 1870 && 1870 * 0.9 === 1683 && 1870 - 1683 === 187, "discount");
    check(
      el("pitch").textContent === "Дайте покупателюповод вернуться" &&
        sel("#coupon span").textContent === "Промокод ВЕСНА" &&
        sel("#coupon b").textContent === "−10%",
      "title",
    );
    check(sel("#end span").textContent === "Промокод — повод заказать снова", "closing");
    check(
      messageText === "Снова за покупками? По коду ВЕСНА — скидка 10% на повторный заказ от 1 500 ₽ до 31 марта.",
      "message",
    );
    check(steps[0].slice(3, 5).join(" ") === "Есть предпросмотр до публикации", "preview copy");
    check(choices[3][2] === "Со второго", "repeat purchase");
    let cues = new Set(),
      observed = new Set(),
      last;
    for (n = 0; n < 1362; n++) {
      frame(n);
      check(visible("title") === n < 110, "title interval");
      if (visible("title"))
        check(safe(box("pitch")) && safe(box("coupon")) && el("pitch").scrollWidth <= 1080, "title fit");
      check((alpha("end") === 1) === n >= 1272, "end");
      check(visible("scene") === n < 1272, "scene");
      if (n >= 1272) {
        const parts = [...el("end").children];
        parts.forEach((node, i) => {
          const start = [1272, 1278, 1287, 1296][i];
          check(Number(node.style.opacity) === +(n >= start), "end card timing");
          check(safe(node.getBoundingClientRect()), "end card fit");
        });
        if (n >= 1296) {
          let state = parts.map((e) => e.style.cssText).join("|");
          if (last) check(last === state, "moving end card");
          last = state;
        }
        continue;
      }
      if (times.has(n)) check(visible(times.get(n)), "expected " + times.get(n));
      for (const id of ["seller", "buyer", "channel"]) {
        if (!visible(id)) continue;
        let m = new DOMMatrix(getComputedStyle(el(id)).transform);
        check(m.is2D && m.b === 0 && m.c === 0 && m.a === m.d, "tilt");
      }
      if ((n >= 122 && n <= 610) || (n >= 686 && n <= 886)) {
        const d = box("seller");
        check(near(d.top, 300) && near(d.height, 1500) && near(d.x + d.width / 2, 540), "seller size");
      }
      if (n >= 625 && n <= 671) check(near(box("seller").height, 2400), "seller zoom");
      if (n >= 1145 && n <= 1255) check(near(box("buyer").height, 2325), "buyer zoom");
      if (n >= 1024 && n < 1116) check(safe(box("note")), "message visibility");
      if (n >= 1000 && n < 1116) check(visible("note") === n > 1014, "notification timing");
      if (n >= 896 && n < 927)
        check(
          visible("writing") &&
            el("writing").textContent === messageText.slice(0, Math.floor((89 * (n - 896)) / 31)),
          "typing",
        );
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
      if (n >= 532 && n < 780) {
        check(visible("sSummary") && !visible("sActive") && !visible("buyer"), "summary before publication");
        check(visible("demoCart") === (n >= 589 && n < 708), "return from preview");
      }
      if (n >= 792 && n < 873) check(visible("sActive") && !visible("buyer"), "published before buyer enters");
      if (step !== -1) {
        const [start, stop, tip, question, answer, target] = steps[step];
        const b = box("guide");
        const label = sel("#guide .choice");
        check(
          safe(b) &&
            near(b.left + b.width / 2, 540) &&
            near(
              b.bottom + 28,
              step === 4 ? box("note").top : local(step === 5 ? "buyer" : "seller", 195, tip)[1],
            ),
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
        } else if (step === 1) {
          check(
            b.bottom + 22 < local("seller", 195, 497)[1] && local("seller", 369, 699)[1] < 1920,
            "preview amount visible",
          );
        }
      }
      if (n === 694)
        check(
          visible("highlight") &&
            near(box("highlight").left + box("highlight").width / 2, local("seller", 25, 119)[0]),
          "back focus",
        );
      const form = n > 145 && n < 486,
        price = n > 1174 && n < 1263;
      check(visible("terms") === form, "seller caption interval");
      check(visible("cartApplied") === price, "buyer caption interval");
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
        const border = box("cartApplied");
        check(safe(border) && box("guide").bottom + 22 < border.top, "promo code highlight");
        check(
          visible("cart6") && el("guide").textContent === "Промокод применёнСкидка 187 ₽ (10%)",
          "savings text",
        );
      }
      if (n >= 1184) {
        const id = "buyer",
          r = sel("#buyer .amount").getBoundingClientRect();
        check(safe(r) && near(r.right, local(id, 364, 0)[0]), "clipped discounted price");
        check(
          near(
            sel("#" + id + " .amount em:last-child").getBoundingClientRect().top,
            r.top + (0.5 * rect(id).width) / 390,
          ),
          "rolling total",
        );
      }
    }
    check(cues.size === 11, "five settings and six guides");
    check(observed.size === 20, "20 taps");
    check(
      choices.slice(1).every(([f], i) => (choices[i + 2]?.[0] ?? 486) - f >= 60),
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
