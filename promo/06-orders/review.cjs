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
    assert(document.fonts.check("700 50px Inter", "Бот сообщил сам"), "font");
    assert(
      document.images.length === 15 && Array.from(document.images).every((o) => o.complete && o.naturalWidth),
      "assets",
    );
    assert(el("title").textContent === "Заказыприходят сами" && el("pa").textContent === "Бот сообщил сам", "copy");
    assert(el("end").textContent === "KorzinaПопробовать кабинет", "final");
    assert(
      sel(".message").innerText.includes("Заказ №1042") &&
        sel(".message strong").textContent === "Заказ готов к выдаче",
      "notification",
    );
    assert(taps.map(([i]) => i).join() === "192,228,282,348,366,384,402,426", "touch times");
    const cues = [
      [0, "lock"],
      [206, "list"],
      [242, "placed"],
      [285, "accepted"],
      [341, "packing0"],
      [351, "packing1"],
      [369, "packing2"],
      [387, "packing3"],
      [405, "packing4"],
      [429, "ready"],
    ];
    const transitions = [195, 231, 330];
    let pa = 0,
      tk = 0;
    assert(introduction === 84, "new opening duration");
    assert(el("arrival").textContent === "Бот прислал вам заказ", "opening caption");
    assert(sel("#intro h1").innerText.trim().replace(/\s+/g, " ") === "Как принять и собрать заказ", "opening title");
    let openingFrames = 0,
      captionFrames = 0;
    for (n = -introduction; n < 726; n++) {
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
      for (const phone of document.querySelectorAll(".phone")) {
        if (!phone.offsetWidth) continue;
        const m = new DOMMatrix(getComputedStyle(phone).transform);
        assert(!m.b && !m.c && near(m.a, m.d), "rotation");
      }
      if (n < 456) {
        const a = box("#single");
        if (n < 288 || n >= 324) assert(near(a.height, 1500) && near(a.left + a.width / 2, 540), "T1");
        if (n < 288 || (n >= 324 && n < 444)) assert(near(a.top + a.height / 2, 1050), "T1 height");
        if (n >= 303 && n <= 309) assert(near(a.height, 2400), "P1");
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
      if (n >= 468 && n <= 594) {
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
        assert(n > 474 && n < 552 && d >= 22 && d <= 40, "pointer");
        assert(box("#pa").left > box("#paired").left + 362 * pairScale, "counter");
      }
      if (visible("#title")) {
        tk++;
        safe("#title span");
        assert(n >= 604 && n < 633 && box("#title").height <= 275, "title time");
      }
      assert(visible("#end") === n >= 636, "brand");
      if (n >= 636) {
        assert(visible("#end strong") === n >= 642 && visible("#end .cta") === n >= 660, "card");
        if (n >= 660) {
          safe("#end .logo");
          safe("#end .cta");
          assert(near(box("#end .logo").width, 260), "mark");
        }
      }
    }
    assert(pa === 77 && tk === 29, "duration of captions");
    assert(openingFrames === 73 && captionFrames === 102, "intro length");
    return { frames: n + introduction, openingFrames, captionFrames, taps: taps.length, pa, tk };
  });
  console.log(result);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
