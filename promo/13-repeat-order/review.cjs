const fs = require("node:fs");
const studio = require("./studio.cjs");
const cues = fs
  .readFileSync("music.py", "utf8")
  .match(/TAPS = \(([^)]+)\)/)[1]
  .replaceAll(/\s/g, "");
studio(async (page) => {
  const result = await page.evaluate((cues) => {
    let n = 0;
    function check(value, message) {
      if (!value) throw Error(n + " · " + message);
    }
    const near = (a, b) => Math.abs(a - b) < 0.7;
    const box = (q) => sel(q).getBoundingClientRect();
    const visible = (q) => box(q).width > 0 && Number(getComputedStyle(sel(q)).opacity) > 0;
    const safe = (q) => {
      const r = box(q);
      check(r.x >= 0 && r.y >= 0 && r.right <= 1080 && r.bottom <= 1920, q + " clipped");
    };
    check(document.fonts.check("700 112px Inter", "Каждую неделю"), "font");
    check(
      [...document.images].every((i) => i.complete && i.naturalWidth > 0),
      "assets",
    );
    for (const id of [...screens, "repeat", "sheet14", "sheet7", "seller"]) {
      check(el(id).naturalWidth === 1170 && el(id).naturalHeight === 2304, "screen " + id);
    }
    check(taps.length === 6 && taps.map((t) => t[0]).join() === cues, "sound");
    check(sel("#end").textContent === "KorzinaПостоянные покупатели — без усилийПопробовать кабинет", "brand copy");
    check(sel("#tk").textContent === "Каждую неделюодно и то же?", "headline");
    check(
      [...document.querySelectorAll(".status span")].every((s) => s.textContent === "9:41"),
      "clock",
    );
    const seen = new Set();
    for (n = 0; n < 636; n++) {
      frame(n);
      check(visible("#tk") === (n >= 94 && n < 123), "headline timing");
      check(visible("#end") === n >= 546, "end");
      check(visible("#scene") === n < 546, "scene");
      if (n >= 546) {
        for (const [q, at] of [
          [".logo", 546],
          ["#end strong", 552],
          ["#end span", 561],
          [".cta", 570],
        ]) {
          check(visible(q) === n >= at, q);
          if (n >= at) safe(q);
        }
        if (n >= 552) check(near(box(".logo").width, 260), "logo");
        continue;
      }
      if (n < 126) {
        for (const i of [0, 1, 2]) {
          if (n >= 18 + i * 18) safe("#week" + i);
          if (n <= 6 + i * 18) check(box("#week" + i).right <= 0, "day entry");
        }
        check(!visible("#device") && !visible("#shop"), "cards only");
        if (visible("#tk")) {
          safe("#tk");
          check(box("#tk").height < 255, "title wrapping");
        }
        continue;
      }
      const target = n >= 456 ? "#shop" : "#device";
      const device = box(target),
        t = new DOMMatrix(getComputedStyle(sel(target)).transform);
      check(t.is2D && t.b === 0 && t.c === 0 && t.a === t.d, "rotation");
      if ((n >= 138 && n <= 450) || n >= 462) {
        const zoom = [
          [225, 279],
          [414, 450],
          [474, 528],
        ].find(([a, b]) => n > a && n < b);
        if (!zoom)
          check(
            near(device.height, 1500) && near(device.top, 300) && near(device.left + device.width / 2, 540),
            "phone",
          );
        else if (n >= zoom[0] + 15 && n <= zoom[1] - 15) check(near(device.height, 2400), "zoom");
      }
      for (const [from, to, id] of [
        [138, 153, "list"],
        [164, 214, "details"],
        [225, 295, "cart"],
        [295, 405, "regular"],
        [405, 450, "selected"],
        [462, 546, "seller"],
      ]) {
        if (n >= from && n < to) check(visible("#" + id), id);
      }
      for (const [from, to, id] of [
        [196, 214, "repeat"],
        [322, 351, "sheet14"],
        [351, 405, "sheet7"],
      ]) {
        if (n >= from && n < to) check(visible("#sheet") && visible("#" + id), "sheet " + id);
      }
      const tap = taps.find(([i]) => n >= i && n < i + 7.2);
      check(!!sel("#ring") === !!tap, "tap");
      if (tap) {
        const [start, x, y] = tap,
          r = box("#ring"),
          v = box("#viewport");
        safe("#ring");
        check(near(r.width, 120 - 40 * clamp((n - start) / 4.5)), "touch size");
        check(
          near(r.left + r.width / 2, v.left + (v.width * x) / 390) &&
            near(r.top + r.height / 2, v.top + (v.height * y) / 768),
          "touch position",
        );
      }
      const hint = hints.find(([a, b]) => n > a && n < b);
      check(visible("#pa") === !!hint, "caption timing");
      if (hint) {
        const [from, to, text, x, y, above] = hint;
        safe("#pa");
        const v = box("#viewport"),
          r = box("#pa"),
          anchor = v.top + (y * v.height) / 768;
        check(near(above ? anchor - r.bottom : r.top - anchor, 34), "caption distance");
        check(sel("#pa span").textContent === text && to - from >= 36, "caption");
        seen.add(text);
      }
    }
    check(seen.size === 2, "two captions");
    return { frames: n, taps: taps.length, labels: [...seen] };
  }, cues);
  console.log(result);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
