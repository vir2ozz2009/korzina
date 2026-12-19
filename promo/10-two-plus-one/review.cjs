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
        marks.join() === "150,204,251,272,318,345,397,432,476,525,594,612,636,744" &&
          marks.join() === taps.map(([f]) => f).join(),
        "sound cues",
      );
      const cues = new Map([
        [90, "create"],
        [150, "create"],
        [186, "terms"],
        [204, "terms"],
        [220, "buy"],
        [230, "buy"],
        [251, "buy"],
        [272, "terms"],
        [289, "gift"],
        [298, "gift"],
        [318, "gift"],
        [345, "terms"],
        [372, "choose"],
        [397, "choose"],
        [400, "chosen"],
        [432, "chosen"],
        [458, "review"],
        [476, "review"],
        [502, "publish"],
        [525, "publish"],
        [547, "enabled"],
        [594, "catalog0"],
        [597, "catalog1"],
        [615, "catalog2"],
        [636, "catalog2"],
        [657, "suggest"],
        [744, "suggest"],
        [747, "cart"],
      ]);
      for (let n = 0; n < 990; n++) {
        frame(n);
        const b = n - 360;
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
        if ((n >= 540 && n <= 564) || (b >= 216 && b <= 300) || (b >= 480 && b < 540)) {
          const box = rect(n < 570 ? "seller" : "buyer");
          check(
            near(box.height, 1500) && near(box.x + box.width / 2, 540) && near(box.y + box.height / 2, 1050),
            "phone position",
          );
        }
        const tap = taps.find(([f]) => f === n);
        if (tap) {
          const [, x, y] = tap;
          const box = rect(n < 570 ? "sellerScreen" : n === 744 ? "detail" : "buyerScreen");
          const factor = box.width / 390;
          const c = rect("ring");
          check(
            near(c.width, 120) &&
              near(c.x + c.width / 2, box.x + x * factor) &&
              near(c.y + c.height / 2, box.y + y * factor),
            "touch",
          );
        }
        const captions = [
          [85, 149, "Продавец создаёт «2+1»"],
          [170, 320, "Задаёт условия акции"],
          [353, 427, "Выбирает товар"],
          [570, 612, "Витрина подскажет сама"],
        ];
        const cue = captions.find(([a, z]) => n > a && n < z);
        check(!!cue === +el("pa").style.opacity > 0, "caption timing");
        if (cue) {
          const box = rect("pa");
          check(box.x > 0 && box.right < 1080 && box.y > 0 && box.bottom < 1920, "caption bounds");
          check(sel("#pa span").textContent === cue[2], "caption");
        }
        if (n >= 90 && n <= 149) {
          check(near(rect("seller").height, 2280) && visible("sellerFocus"), "2+1 row");
          const f = rect("sellerFocus");
          check(f.x > 0 && f.right < 1080 && f.y > rect("pa").bottom, "create button covered");
        }
        if (n === 229 || n === 297) check(visible("entry"), "quantity input");
        if (n === 230 || n === 298) check(!visible("entry"), "number hidden");
        if (n === 395 || n === 410) {
          const yogurt = rect("sellerFocus");
          check(yogurt.y > rect("pa").bottom && yogurt.left > 0 && yogurt.right < 1080, "selection visible");
        }
        if (b >= 290 && b < 540) {
          const before = b < 387;
          check(visible("cart") === !before && visible("suggest") === before, "two then three");
          if (visible("spotlight")) {
            const box = rect("spotlight");
            check(box.x > 0 && box.right < 1080 && box.top > 0 && box.bottom < 1920, "focus clipped");
            check(el("detail").style.backgroundImage.includes(before ? "suggest.webp" : "cart.webp"), "focus source");
          }
          if ((b >= 317 && b <= 384) || (b >= 406 && b <= 456)) {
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
        if (b >= 480 && b < 540)
          check(
            visible("cart") &&
              !visible("spotlight") &&
              !ring.isConnected &&
              near(rect("cart").x, rect("buyerScreen").x),
            "total hold",
          );
        check(visible("scene") === n < 900 && +el("end").style.opacity === +(n >= 900), "closing");
        [...el("end").children].forEach((e, i) =>
          check(+e.style.opacity === +(n >= [900, 906, 915, 924][i]), "closing cue"),
        );
        if (n >= 924)
          check(
            near(sel(".logo").getBoundingClientRect().width, 260) &&
              sel("#end span").textContent === "Корзины становятся больше" &&
              sel(".cta").textContent === "Попробовать кабинет",
            "closing card",
          );
      }
      return "OK: 990 frames, 14 taps, seller controls, four captions, gift hint and badge zooms, cart hold, closing card";
    }, marks),
  );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
