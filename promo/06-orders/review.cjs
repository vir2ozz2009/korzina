const studio = require("./studio.cjs");
studio(async (p) => {
  const result = await p.evaluate(() => {
    let n = 0;
    const assert = (ok, message) => {
      if (!ok) throw Error("frame " + n + " · " + message);
    };
    const box = (s) => sel(s).getBoundingClientRect();
    const alpha = (s) => Number(getComputedStyle(sel(s)).opacity);
    const near = (actual, wanted) => Math.abs(actual - wanted) < 0.5;
    const visible = (s) => box(s).width > 0 && alpha(s) > 0;
    const safe = (s) => {
      const r = box(s);
      assert(r.left >= 0 && r.top >= 0 && r.right <= 1080 && r.bottom <= 1920, s);
    };
    assert(document.fonts.check("700 50px Inter", "Бот сам сообщает покупателю,что заказ можно забрать"), "font");
    assert(
      document.images.length === 19 && Array.from(document.images).every((o) => o.complete && o.naturalWidth),
      "assets",
    );
    assert(
      el("title").textContent.trim() === "Заказ под контролем.Покупатель в курсе." &&
        el("pa").textContent === "Бот сам сообщает покупателю,что заказ можно забрать",
      "copy",
    );
    assert(el("end").textContent === "KorzinaПопробовать кабинет", "final");
    assert(
      sel(".message").innerText.includes("Заказ №1042") &&
        sel(".message strong").textContent === "Заказ готов к выдаче",
      "notification",
    );
    assert(taps.map(([i]) => i).join() === "192,366,418,489,692,739,802,815,878,908,926,944,962,1043", "touch times");
    const cues = [
      [0, "lock"],
      [206, "list"],
      [369, "new"],
      [454, "found"],
      [503, "placed"],
      [695, "accepted"],
      [901, "packing0"],
      [911, "packing1"],
      [929, "packing2"],
      [947, "packing3"],
      [965, "packing4"],
      [1046, "ready"],
    ];
    const transitions = [195, 492, 890];
    const counts = {};
    let pa = 0,
      tk = 0;
    assert(introduction === 84, "new opening duration");
    assert(el("arrival").textContent === "Бот прислал вам заказ", "opening caption");
    assert(sel("#intro h1").innerText.trim().replace(/\s+/g, " ") === "Как принять и собрать заказ", "opening title");
    let openingFrames = 0,
      captionFrames = 0;
    for (n = -introduction; n < 1446; n++) {
      frame(n + introduction);
      if (n < 0) {
        if (visible("#intro")) {
          openingFrames++;
          safe("#intro h1");
          safe("#intro .art");
          assert(box("#intro h1").width < 976 && box("#intro h1").height < 260, "opening size");
          assert(box("#intro h1").bottom < box("#single").top, "overlap");
        }
        assert(!visible("#pa") && !visible("#arrival") && !visible("#title") && !visible("#end"), "opening isolation");
        continue;
      }
      if (visible("#arrival")) {
        captionFrames++;
        safe("#arrival");
        const d = box("#alert11").top - box("#arrival").bottom;
        assert(n > 16 && n < 119 && d >= 22 && d <= 40, "opening arrow");
        assert(box("#arrival").top > box("#clock").bottom, "clock overlap");
        assert(!visible("#pa"), "one caption");
      }
      const guide = guides.find(([start, end]) => n > start && n < end);
      assert(!!guide === visible("#guide"), "guide visibility");
      if (guide) {
        const [, , icon, copy, side, areas] = guide;
        assert(!visible("#arrival") && !visible("#pa"), "only one annotation");
        safe("#guide");
        assert(el("guideText").textContent === copy, "caption");
        counts[icon] = (counts[icon] || 0) + 1;
        const bounds = box("#guide");
        assert(bounds.left > 40 && bounds.right < 1040, "caption margins");
        const targets = document.querySelectorAll("#spot .outline rect");
        assert(targets.length === areas.length + Number(icon === "search" && n >= 454), "focus count");
        const first = targets[0].getBoundingClientRect();
        const sheet = sheets.find(([id]) => id === icon);
        const distance = sheet
          ? box("#options").top + sheet[5] * scale - bounds.bottom
          : side === "above"
            ? first.top - bounds.bottom
            : bounds.top - first.bottom;
        if (sheet) {
          assert(visible("#accepted") && visible("#" + icon), "open order actions");
          assert(!visible("#assembly"), "no change of order");
        }
        assert(distance > 22 && distance < 40, "pointer position");
        for (const node of targets) {
          const rect = node.getBoundingClientRect();
          assert(rect.top > bounds.bottom || rect.bottom < bounds.top, "control hidden");
        }
      }
      if (n === 430 || n === 436 || n === 443 || n === 452) {
        assert(visible("#found") && visible("#new") && visible("#cursor"), "number entry");
        assert(visible("#cover") === n < 448, "digit cover");
      }
      if (n >= 454 && n < 492) assert(visible("#found") && !visible("#new") && !visible("#list"), "only one result");
      for (const phone of document.querySelectorAll(".phone")) {
        if (!phone.offsetWidth) continue;
        const m = new DOMMatrix(getComputedStyle(phone).transform);
        assert(!m.b && !m.c && near(m.a, m.d), "rotation");
      }
      if (n < 1103) {
        const a = box("#single");
        if (n < 698 || n >= 734) assert(near(a.height, 1500) && near(a.left + a.width / 2, 540), "T1");
        if (n < 698 || (n >= 734 && n < 1091)) assert(near(a.top + a.height / 2, 1050), "T1 height");
        if (n >= 713 && n <= 719) assert(near(a.height, 2400), "P1");
        if (!transitions.some((start) => n >= start && n < start + 11)) {
          const key = cues.filter(([time]) => time <= n).at(-1)[1];
          assert(visible("#" + key), "seller state " + key);
        }
        if (n < 195) {
          assert(document.querySelectorAll(".alert").length === 3, "stack");
          for (const [i, time] of [0.3, 2, 3.7].entries()) {
            const node = document.querySelectorAll(".alert")[i];
            if (Math.abs(n / 30 - time) > 0.2) assert(+node.style.opacity === +(n / 30 > time), "notification");
            assert(
              node.querySelector("span").getBoundingClientRect().right <= node.getBoundingClientRect().right - 8,
              "wide notification",
            );
          }
        }
        const touch = taps.find(([i]) => n >= i && n < i + 7.2);
        assert(!!touch === !!sel("#ring"), "tap count");
        if (touch && touch[0] === n) {
          const ring = box("#ring");
          assert(near(ring.width, 120) && alpha("#ring") === 0.6, "touch");
          const glass = box("#single .glass");
          assert(
            near(ring.left + ring.width / 2, glass.left + touch[1] * scale) &&
              near(ring.top + ring.height / 2, glass.top + touch[2] * scale),
            "touch coordinates",
          );
        }
      }
      if (n >= 1115 && n <= 1241) {
        const left = box("#seller"),
          right = box("#buyer");
        safe("#seller");
        safe("#buyer");
        assert(near(left.height, 1180) && near(right.height, 1180) && near(right.left - left.right, 40), "T2");
        assert(visible("#paired") && visible("#note"), "paired order");
        assert(box(".message strong").height < 45, "wide status");
      }
      if (visible("#pa")) {
        pa++;
        safe("#pa");
        const d = box("#note").top - box("#pa").bottom;
        assert(n > 1121 && n < 1237 && d >= 22 && d <= 40, "pointer");
        const paBox = box("#pa"),
          noteBox = box("#note");
        const tip =
          paBox.left + (parseFloat(el("pa").style.getPropertyValue("--to")) * paBox.width) / el("pa").offsetWidth;
        assert(near(tip, noteBox.left + noteBox.width / 2), "buyer message pointer");
        assert(paBox.left > 38 && paBox.right < 1042, "notification margins");
        assert(paBox.top > box("#paired").top + 205 * pairScale, "status visible");
      }
      if (visible("#title")) {
        tk++;
        safe("#title b");
        safe("#title span");
        safe("#title svg");
        assert(box("#title b").width < 985, "title width");
        assert(n >= 1251 && n < 1353 && box("#title").height <= 500, "title time");
      }
      assert(visible("#end") === n >= 1356, "brand");
      if (n >= 1356) {
        assert(visible("#end strong") === n >= 1362 && visible("#end .cta") === n >= 1380, "card");
        if (n >= 1380) {
          safe("#end .logo");
          safe("#end .cta");
          assert(near(box("#end .logo").width, 260), "mark");
        }
      }
    }
    assert(pa === 115 && tk === 102, "duration of captions");
    assert(openingFrames === 73 && captionFrames === 102, "intro length");
    assert(guides.length === 12 && guides.every(([a, b, icon]) => counts[icon] === b - a - 1), "guide duration");
    return { counts, frames: n + introduction, openingFrames, captionFrames, taps: taps.length, pa, tk };
  });
  console.log(result);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
