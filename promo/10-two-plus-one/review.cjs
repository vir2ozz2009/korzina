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
        marks.join() === "150,204,251,272,318,345,397,432,476,579,692,710,734,842" &&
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
        [579, "publish"],
        [605, "enabled"],
        [654, "enabled"],
        [692, "catalog0"],
        [695, "catalog1"],
        [713, "catalog2"],
        [734, "catalog2"],
        [755, "suggest"],
        [842, "suggest"],
        [845, "cart"],
      ]);
      for (let n = 0; n < 1088; n++) {
        frame(n);
        const b = n - 458;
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
        if ((n >= 600 && n <= 662) || (b >= 216 && b <= 300) || (b >= 480 && b < 540)) {
          const box = rect(n < 668 ? "seller" : "buyer");
          check(
            near(box.height, 1500) && near(box.x + box.width / 2, 540) && near(box.y + box.height / 2, 1050),
            "phone position",
          );
        }
        const tap = taps.find(([f]) => f === n);
        if (tap) {
          const [, x, y] = tap;
          const box = rect(n < 668 ? "sellerScreen" : n === 842 ? "detail" : "buyerScreen");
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
          [85, 149, "Продавец создает акцию 2+1"],
          [170, 320, "Задаёт условия акции"],
          [353, 427, "Выбирает товар"],
          [503, 586, "Кнопка «Опубликовать»\nсразу запускает акцию"],
          [668, 710, "Витрина подскажет сама"],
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
        if (n >= 504 && n <= 585) {
          const focus = rect("sellerFocus");
          const pa = rect("pa");
          check(visible("publish") && focus.bottom < pa.top && pa.bottom < 1750, "publish button covered");
          check(near(focus.x + focus.width / 2, 540), "publish centered");
        }
        if (n >= 601 && n < 660) {
          check(visible("enabled") && !visible("publish") && !visible("buyer"), "list hold");
          const focus = rect("sellerFocus");
          check(
            focus.left > 0 && focus.right < 1080 && focus.top > 0 && focus.bottom < 1920,
            "enabled switch in frame",
          );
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
        check(visible("scene") === n < 998 && +el("end").style.opacity === +(n >= 998), "closing");
        [...el("end").children].forEach((e, i) =>
          check(+e.style.opacity === +(n >= [998, 1004, 1013, 1022][i]), "closing cue"),
        );
        if (n >= 1022)
          check(
            near(sel(".logo").getBoundingClientRect().width, 260) &&
              sel("#end span").textContent === "Корзины становятся больше" &&
              sel(".cta").textContent === "Попробовать кабинет",
            "closing card",
          );
      }
      return "OK: 1088 frames, 14 taps, seller controls, five captions, gift hint and badge zooms, cart hold, closing card";
    }, marks),
  );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
