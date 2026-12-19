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
        marks.join() === "78,132,168,234,252,270,288" && marks.join() === taps.map(([f]) => f).join(),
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
        [273, "catalog3"],
        [291, "cart"],
      ]);
      for (let n = 0; n < 540; n++) {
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
        if ((n >= 72 && n <= 204) || (n >= 216 && n <= 306) || (n >= 354 && n < 450)) {
          const box = rect(n < 210 ? "seller" : "buyer");
          check(
            near(box.height, 1500) && near(box.x + box.width / 2, 540) && near(box.y + box.height / 2, 1050),
            "phone position",
          );
        }
        const tap = taps.find(([f]) => f === n);
        if (tap) {
          const [, x, y] = tap;
          const box = rect(n < 210 ? "sellerScreen" : "buyerScreen");
          const c = rect("ring");
          check(
            near(c.width, 120) &&
              near(c.x + c.width / 2, box.x + x * scale) &&
              near(c.y + c.height / 2, box.y + y * scale),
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
        if (n >= 321 && n <= 339) {
          const box = rect("cart");
          check(near(rect("buyer").height, 2400) && near(box.y + (496 * box.height) / 768, 960), "discount zoom");
        }
        if (n >= 360 && n < 450)
          check(visible("cart") && !ring.isConnected && near(rect("cart").x, rect("buyerScreen").x), "total hold");
        check(visible("scene") === n < 450 && +el("end").style.opacity === +(n >= 450), "closing");
        [...el("end").children].forEach((e, i) =>
          check(+e.style.opacity === +(n >= [450, 456, 465, 474][i]), "closing cue"),
        );
        if (n >= 474)
          check(
            near(sel(".logo").getBoundingClientRect().width, 260) &&
              sel("#end span").textContent === "Корзины становятся больше" &&
              sel(".cta").textContent === "Попробовать кабинет",
            "closing card",
          );
      }
      return "OK: 540 frames, 7 taps, two captions, 1.6x zoom, cart hold, closing card";
    }, marks),
  );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
