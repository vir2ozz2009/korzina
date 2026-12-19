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
    check(taps.map((t) => outputFrame(t[0])).join() === cues.join() && cues.length === 15, "audio");
    check(el("end").textContent === "KorzinaЛюбимый товар со скидкойПопробовать кабинет", "brand copy");
    check(
      sel("#title strong").textContent === "Любимый товар" && sel("#title span").textContent === "со скидкой",
      "opening copy",
    );
    check(sel("#mark svg.lucide-star") && el("benefit").textContent === "−20%", "star and discount");
    check(sel(".status span").textContent === "9:41", "clock");
    const events = new Map([
      [-84, "hero"],
      [-12, "home"],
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
      [667, "sactive"],
      [750, "cart"],
    ]);
    const marks = new Set();
    let homeHold = 0,
      simpleHold = 0,
      savingsHold = 0,
      repeatHold = 0,
      cartHold = 0,
      draftHold = 0,
      publishHold = 0,
      activeHold = 0,
      favoriteHold = 0;
    for (k = 0; k < 1596; k++) {
      const n = uiFrame(k);
      frame(k);
      check(visible("#title") === k < 78, "opening");
      if (k <= 66) {
        inside("#mark");
        inside("#title strong");
        inside("#title span");
      }
      check(visible("#end") === k >= 1506, "end");
      check(visible("#scene") === (k >= 66 && k < 1506), "phone");
      if (k >= 1506) {
        for (const [q, start] of [
          [".logo", 1506],
          ["#end strong", 1512],
          ["#end span", 1521],
          [".cta", 1530],
        ]) {
          check(visible(q) === k >= start, q + " cue");
          if (k >= start) inside(q);
        }
        if (k >= 1512) check(near(box(".logo").width, 260), "logo size");
        continue;
      }
      if (k < 78) continue;
      for (const [id, from, to] of [
        ["favorite", 102, 203],
        ["homeFocus", 237, 336],
        ["homeHint", 243, 326],
        ["benefit", 125, 203],
        ["chooseFocus", 351, 423],
        ["simple", 349, 422],
        ["chosen", 552, 719],
        ["priceFocus", 553, 716],
        ["percent", 560, 713],
        ["priceChange", 566, 713],
        ["draftFocus", 739, 806],
        ["sellerIntro", 739, 806],
        ["publishFocus", 1152, 1213],
        ["activeFocus", 1224, 1289],
        ["enabled", 1224, 1289],
        ["repeat", 1340, 1490],
        ["receipt", 1321, 1497],
        ["saving", 1327, 1497],
      ]) {
        const q = "#" + id;
        check(visible(q) === (k > from && k < to), q + " window");
        if (visible(q)) inside(q);
      }
      if (k >= 749 && k <= 796) {
        check(
          visible("#s10") &&
            el("sellerIntro").innerText.replace(/\s+/g, " ") === "Вы включаете акцию в своём кабинете" &&
            el("draftFocus").style.opacity === "1",
          "seller draft",
        );
        check(box("#draftFocus").bottom + 28 < box("#sellerIntro").top, "draft label");
        draftHold++;
      }
      if (k >= 1164 && k <= 1207) {
        check(visible("#ssummary") && el("publishFocus").style.opacity === "1" && visible("#modal"), "publish button");
        if (k === 1207)
          check(
            near(
              box("#ring").top + box("#ring").height / 2,
              box("#publishFocus").top + box("#publishFocus").height / 2,
            ),
            "publish tap",
          );
        publishHold++;
      }
      if (k >= 1235 && k <= 1279) {
        check(
          visible("#sactive") &&
            el("enabled").textContent === "Акция включена" &&
            el("activeFocus").style.opacity === "1" &&
            !visible("#modal"),
          "active",
        );
        check(box("#activeMask").bottom + 32 < box("#enabled").top, "status clearance");
        activeHold++;
      }
      if (k >= 255 && k <= 316) {
        check(
          visible("#home") && el("homeFocus").style.opacity === "1" && el("homeHint").style.opacity === "1",
          "home focus",
        );
        check(box("#homeHint").top - box("#homeFocus").bottom > 45, "home clearance");
        check(
          el("homeHint").innerText.replace(/\s+/g, " ") === "Покупатель открывает «Любимый товар» с главной",
          "home caption",
        );
        homeHold++;
      }
      if (k === 333) {
        const spot = box("#homeFocus"),
          ring = box("#ring");
        check(
          visible("#home") &&
            Math.abs(spot.x + spot.width / 2 - ring.x - ring.width / 2) < 2 &&
            Math.abs(spot.y + spot.height / 2 - ring.y - ring.height / 2) < 2,
          "home tap",
        );
      }
      if (k >= 136 && k <= 193) {
        check(
          visible("#hero") && box("#benefit").left > box("#favorite").right + 27 && el("benefit").style.opacity === "1",
          "favorite discount",
        );
        favoriteHold++;
      }
      if (k >= 361 && k <= 413) {
        check(
          visible("#start") && el("simple").style.opacity === "1" && el("chooseFocus").style.opacity === "1",
          "choice hint",
        );
        check(
          el("simple").innerText.replace(/\s+/g, " ").trim() === "Выбрать любимый товар очень просто",
          "choice wording",
        );
        check(box("#simple").top > box("#chooseFocus").bottom + 40, "button clearance");
        simpleHold++;
      }
      if (k >= 1336 && k <= 1484) {
        check(
          visible("#cart") &&
            el("saving").style.opacity === "1" &&
            box("#saving").top > box("#receipt").top &&
            box("#saving").bottom < box("#receipt").bottom,
          "cart discount",
        );
        cartHold++;
      }
      if (k >= 588 && k <= 703) {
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
            el("economy").textContent === "Экономия 90 ₽" &&
            el("percent").textContent === "−20%",
          "savings",
        );
        check(450 - 360 === 90 && (450 - 360) / 450 === 0.2, "price difference");
        check(el("priceFocus").style.opacity === "1" && el("percent").style.opacity === "1", "discount visible");
        check(
          box("#percent").left > box("#priceFocus").right + 30 && box("#percent").right < box("#chosen").right - 20,
          "price and percentage clearance",
        );
        savingsHold++;
      }
      if (k >= 1351 && k <= 1480) {
        check(
          visible("#cart") && el("repeat").style.opacity === "1" && el("saving").style.opacity === "1",
          "repeat purchase hold",
        );
        check(
          box("#receipt").top - box("#repeat").bottom > 58 &&
            box("#repeat").top > box("#cart").top + (box("#cart").width * 325) / 390,
          "cart text clearance",
        );
        check(
          el("repeat").innerText.replace(/\s+/g, " ").trim() ===
            "Скидка на любимый товар может стать поводом вернуться",
          "cart message",
        );
        for (const line of el("repeat").children) {
          const style = getComputedStyle(line);
          check(
            Number(style.fontWeight) <= 500 && style.textDecorationLine === "none" && line.tagName === "SPAN",
            "regular text",
          );
          check(line.getBoundingClientRect().width < box("#repeat").width - 28, "cart padding");
        }
        repeatHold++;
      }
      const move = [-24, 276, 738].some((a) => n >= a && n < a + 12);
      const ph = box("#device"),
        v = box("#viewport");
      const matrix = new DOMMatrix(getComputedStyle(el("device")).transform);
      check(matrix.is2D && matrix.b === 0 && matrix.c === 0 && matrix.a === matrix.d, "rotation");
      const zooms = [
        [92, 211],
        [235, 333],
        [348, 420],
        [551, 721],
        [738, 809],
        [834, 894],
        [1139, 1222],
        [1222, 1292],
        [1319, 1499],
      ];
      if (!move && !zooms.some(([a, b]) => k > a && k < b))
        check(near(ph.height, 1500) && near(ph.top, 300) && near(ph.left + ph.width / 2, 540), "position");
      if (zooms.some(([a, b]) => k >= a + 15 && k <= b - 15)) check(near(ph.height, 2400), "scale");
      check(visible("#depart") === move, "vertical change");
      check(visible("#pan") === (n > 525 && n < 546), "scroll");
      check(visible("#modal") === ((n > 429 && n < 516) || (n > 621 && n < 667)), "sheet");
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
    check(marks.size === 3 && [...marks].every((t) => t.startsWith("Вы ")) && homeHold === 62, "captions count");
    check(
      favoriteHold >= 57 &&
        simpleHold >= 53 &&
        cartHold >= 148 &&
        savingsHold >= 115 &&
        repeatHold >= 129 &&
        draftHold === 48 &&
        publishHold === 44 &&
        activeHold === 45,
      "read time",
    );
    return {
      frames: k,
      homeHold,
      simpleHold,
      favoriteHold,
      savingsHold,
      cartHold,
      repeatHold,
      draftHold,
      publishHold,
      activeHold,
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
