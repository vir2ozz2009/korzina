const fs = require("node:fs");
const studio = require("./studio.cjs");
const cues = fs
  .readFileSync("music.py", "utf8")
  .match(/TAPS = \(([^)]+)\)/)[1]
  .replaceAll(/\s/g, "");
studio(async (page) => {
  const result = await page.evaluate((cues) => {
    let n = 0;
    function check(ok, msg) {
      if (!ok) throw Error(n + " · " + msg);
    }
    const near = (a, b) => Math.abs(a - b) < 0.8;
    const box = (q) => sel(q).getBoundingClientRect();
    const visible = (q) => box(q).width > 0 && Number(getComputedStyle(sel(q)).opacity) > 0;
    const safe = (q) => {
      const r = box(q);
      check(r.left >= 0 && r.top >= 0 && r.right <= 1080 && r.bottom <= 1920, q + " clipped");
    };
    check(document.fonts.check("700 108px Inter", "Регулярный заказ"), "type");
    check(
      [...document.images].every((i) => i.complete && i.naturalWidth > 0),
      "assets",
    );
    for (const i of document.querySelectorAll('img[src$=".webp"]'))
      check(i.naturalWidth === 1170 && i.naturalHeight === 2304, i.src);
    check(taps.length === 10 && taps.map((t) => t[0]).join() === cues, "clicks");
    check(TOTAL - END === 90 && TOTAL === 1291, "duration");
    check(859 - Math.round(859 * 0.05) === 816, "price");
    check(sel("#tk").textContent === "Регулярный заказсо скидкой", "headline");
    check(sel("#end span").textContent === "Клиент выбирает период.Вы задаёте скидку.", "closing");
    const seen = new Set();
    for (n = 0; n < TOTAL; n++) {
      frame(n);
      check(visible("#tk") === (n > 78 && n < 131), "headline timing");
      check(visible("#end") === n >= END, "end timing");
      check(visible("#scene") === n < END, "scene");
      if (n >= END) {
        for (const [q, at] of [
          [".logo", 0],
          ["#end strong", 6],
          ["#end span", 15],
          [".cta", 24],
        ]) {
          check(visible(q) === n >= END + at, q);
          if (n >= END + at) safe(q);
        }
        if (n >= END + 6) check(near(box(".logo").width, 260), "logo");
        continue;
      }
      const tap = taps.find(([i]) => n >= i && n < i + 7.2);
      check(!!sel("#ring") === !!tap, "tap");
      if (tap) {
        const [start, id, x, y] = tap;
        const r = box("#ring"),
          a = rect(id, x, y, 0, 0);
        safe("#ring");
        check(near(r.width, 120 - 40 * clamp((n - start) / 4.5)), "touch size");
        check(near(r.left + r.width / 2, a.left) && near(r.top + r.height / 2, a.top), "touch position");
        if (id === "bot" && n === start) {
          const b = box("#reminder");
          check(near(a.left, b.left + b.width / 2) && near(a.top, b.top + b.height / 2), "Telegram");
        }
      }
      const hint = hints.find(([a, b]) => n > a && n < b);
      check(+visible("#pa") + +visible("#saving") === Number(!!hint), "label count");
      if (hint) {
        const [a, b, id, y, name, x = 195, below = false] = hint,
          q = name ? "#pa" : "#saving";
        safe(q);
        const anchor = id === "bot" ? box(".message").top : rect(id, x, y, 0, 0).top;
        const distance = below ? box(q).top - anchor : anchor - box(q).bottom;
        check(distance >= 0 && distance <= 40 && b - a >= 80, "label distance " + distance);
        if (name) check(sel("#pa span").innerHTML === name, "copy");
        seen.add(sel(q).textContent);
      }
      if (visible("#focus")) safe("#focus");
      for (const [a, b, q] of [
        [150, 291, "off"],
        [197, 240, "open"],
        [240, 291, "five"],
        [303, 383, "on"],
        [398, 527, "list"],
        [496, 527, "repeat"],
        [538, 588, "cart"],
        [588, 677, "regular"],
        [689, 726, "sheet14"],
        [726, 780, "sheet7"],
        [792, 841, "selected"],
        [841, 879, "done"],
        [901, 1008, "reminder"],
        [1020, 1058, "again"],
        [1069, 1098, "discountTop"],
        [1098, 1201, "discount"],
      ]) {
        if (n >= a && n < b) check(visible("#" + q), "missing " + q);
      }
    }
    check(seen.size === 5, "five labels");
    return { frames: n, taps: taps.length, labels: [...seen] };
  }, cues);
  console.log(result);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
