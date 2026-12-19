const fs = require("node:fs");
const studio = require("./studio.cjs");
const marks = fs
  .readFileSync("music.py", "utf8")
  .match(/TAPS = \(([^)]+)\)/)[1]
  .split(",")
  .map(Number);
studio(async (page) => {
  console.log(
    await page.evaluate((marks) => {
      function assert(ok, message) {
        if (!ok) throw Error(message);
      }
      const rect = (id) => el(id).getBoundingClientRect();
      const near = (a, b) => Math.abs(a - b) < 0.25;
      const visible = (id) => !!rect(id).width;
      assert(innerWidth === 1080 && innerHeight === 1920, "viewport");
      assert(document.fonts.check("700 50px Inter", "Витрина"), "Inter");
      assert(
        [...document.querySelectorAll(".screen img")].every(
          (img) => img.naturalWidth === 1170 && img.naturalHeight === 2304,
        ),
        "screen resolution",
      );
      assert(
        marks.join() === "78,132,168,234,252,276,384" && marks.join() === taps.map(([f]) => f).join(),
        "sound cues",
      );
      const cues = new Map([
        [78, "create"],
        [102, "terms"],
        [132, "choose"],
        [135, "chosen"],
        [168, "publish"],
        [171, "enabled"],
        [234, "catalog0"],
        [237, "catalog1"],
        [255, "catalog2"],
        [276, "catalog2"],
        [297, "suggest"],
        [384, "suggest"],
        [387, "cart"],
      ]);
      for (let n = 0; n < 630; n++) {
        frame(n);
        const check = (test, what) => assert(test, "Frame " + n + ": " + what);
        if (cues.has(n)) check(visible(cues.get(n)), "screen");
        if (n < 60) check(!visible("seller") && !visible("buyer"), "opening");
        if (n === 46) {
          check(el("math").textContent === "1+1=3", "equation");
          for (const cup of ["cupL", "cupR", "cupC"]) {
            const box = rect(cup);
            check(box.x > 0 && box.right < 1080 && box.bottom < 1920, "cup position");
          }
        }
        if ((n >= 72 && n <= 204) || (n >= 216 && n <= 300) || (n >= 480 && n < 540)) {
          const box = rect(n < 210 ? "seller" : "buyer");
          check(
            near(box.height, 1500) && near(box.x + box.width / 2, 540) && near(box.y + box.height / 2, 1050),
            "phone position",
          );
        }
        const tap = taps.find(([f]) => f === n);
        if (tap) {
          const [, x, y] = tap;
          const box = rect(n < 210 ? "sellerScreen" : n === 384 ? "detail" : "buyerScreen");
          const factor = box.width / 390;
          const c = rect("ring");
          check(
            near(c.width, 120) &&
              near(c.x + c.width / 2, box.x + x * factor) &&
              near(c.y + c.height / 2, box.y + y * factor),
            "touch",
          );
        }
        if (el("pa").style.opacity > 0) {
          const box = rect("pa");
          check(box.x > 0 && box.right < 1080 && box.y > 0 && box.bottom < 1920, "caption bounds");
          check(
            n > 168 &&
              n < 252 &&
              sel("#pa span").textContent === (n < 210 ? "Акцию создаёте вы" : "Витрина подскажет сама"),
            "caption",
          );
        } else check(n <= 168 || n === 210 || n >= 252, "missing caption");
        if (n >= 290 && n < 540) {
          const before = n < 387;
          check(visible("cart") === !before && visible("suggest") === before, "two then three");
          if (visible("spotlight")) {
            const box = rect("spotlight");
            check(box.x > 0 && box.right < 1080 && box.top > 0 && box.bottom < 1920, "focus clipped");
            check(el("detail").style.backgroundImage.includes(before ? "suggest.webp" : "cart.webp"), "focus source");
          }
          if ((n >= 317 && n <= 384) || (n >= 406 && n <= 456)) {
            check(visible("spotlight"), "focus missing");
            const factor = rect("detail").width / 390;
            check(near(factor, scale * (before ? 1.6 * 1.15 : 1.675 * 1.22)), "camera zoom");
            const box = rect("spotlight"),
              crop = rect("detail");
            const targets = before
              ? [
                  [28, 287, 265, 17],
                  [28, 308, 118.1875, 44],
                ]
              : [[251.171875, 189, 110.828125, 44]];
            for (const [x, y, w, h] of targets) {
              check(
                crop.x + factor * x >= box.left &&
                  crop.y + factor * y >= box.top &&
                  crop.x + factor * (x + w) <= box.right &&
                  crop.y + factor * (y + h) <= box.bottom,
                "focus bounds",
              );
            }
            const screen = rect(before ? "suggest" : "cart");
            const sumY = screen.y + ((before ? 570 : 540) * screen.height) / 768;
            check(sumY > box.bottom && sumY < 1820, "total outside shot");
          }
        }
        if (n >= 480 && n < 540)
          check(
            visible("cart") &&
              !visible("spotlight") &&
              !ring.isConnected &&
              near(rect("cart").x, rect("buyerScreen").x),
            "total hold",
          );
        check(visible("scene") === n < 540 && +el("end").style.opacity === +(n >= 540), "closing");
        [...el("end").children].forEach((e, i) =>
          check(+e.style.opacity === +(n >= [540, 546, 555, 564][i]), "closing cue"),
        );
        if (n >= 564)
          check(
            near(sel(".logo").getBoundingClientRect().width, 260) &&
              sel("#end span").textContent === "Корзины становятся больше" &&
              sel(".cta").textContent === "Попробовать кабинет",
            "closing card",
          );
      }
      return "OK: 630 frames, 7 taps, two captions, gift hint and badge zooms, cart hold, closing card";
    }, marks),
  );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
