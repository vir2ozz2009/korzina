// Check the whole timeline against the storyboard, independently of the encoder.
const studio = require("./studio.cjs");
studio(async (page) => {
  const report = await page.evaluate(async () => {
    const visible = (id) => getComputedStyle(el(id)).display !== "none";
    function requireValue(ok, message, n) {
      if (!ok) throw Error("frame " + n + ": " + message);
    }
    let cuts = 0,
      tip = 0,
      touched = [],
      last = "",
      held = 0;
    for (let n = 0; n < 480; n++) {
      frame(n);
      const check = (value, message) => requireValue(value, message, n);
      check(visible("scene") === n < 390, "outro");
      if (n < 390) {
        const target = n <= 210 ? "seller" : "buyer";
        const { width, height, left, top } = el(target).getBoundingClientRect();
        if ((n <= 156 || n >= 198) && (n <= 210 || n >= 222)) {
          check(
            Math.abs(height - 1500) < 0.1 &&
              Math.abs(left + width / 2 - 540) < 0.1 &&
              Math.abs(top + height / 2 - 1050) < 0.1,
            "T1",
          );
        }
        if (n >= 171 && n <= 183) check(Math.abs(height - 2400) < 0.1, "P1");
        const hit = taps.find(([s]) => s === n);
        if (hit) {
          let r = ring.getBoundingClientRect();
          check(Math.abs(r.width - 120) < 0.1 && Math.abs(r.height - 120) < 0.1, "touch ring");
          const g = sel("#" + target + " .glass").getBoundingClientRect();
          const x = (r.left + 60 - g.left) / scale,
            y = (r.top + 60 - g.top) / scale;
          if (n === 270) {
            let b = sel(".actions").getBoundingClientRect();
            check(
              Math.abs((b.left + b.right) / 2 - r.left - 60) < 1 && Math.abs((b.top + b.bottom) / 2 - r.top - 60) < 1,
              "shop button",
            );
          }
          touched.push([n, Math.round(x), Math.round(y - 54)]);
        }
        if (n < 210) {
          if (n >= 15 && n < 93) {
            const counter = Math.min(19, Math.max(0, Math.floor(((n - 30) * 12) / 30)));
            check(visible("type" + counter), "typing");
          }
          if (n >= 93 && n < 135) check(visible("photo"), "photo");
          if (n >= 135 && n < 147) check(visible("confirm"), "confirm");
          if (n >= 156) check(visible("history"), "history");
        }
        if (n >= 210) {
          check(visible("note") === n >= 222, "notification");
          check(visible("sets") === n < 321, "store");
          check(visible("added") === (n >= 321 && n < 381), "cart");
          if (n >= 381) check(visible("collapsed"), "counter");
        }
      } else {
        const children = [...el("end").children];
        check(
          children.every((c, i) => +c.style.opacity === +(n >= [390, 396, 405, 414][i])),
          "outro timing",
        );
        if (n >= 414) {
          const key = children
            .map((c) => {
              let r = c.getBoundingClientRect();
              check(r.left > 30 && r.right < 1050, "safe margins");
              return [r.x, r.y, r.width, r.height];
            })
            .flat()
            .join("/");
          if (last) check(last === key, "outro motion");
          last = key;
          held++;
        }
      }
      const alpha = +el("pa").style.opacity;
      if (alpha > 0) {
        check(n > 222 && n < 270, "caption window");
        const a = el("pa").getBoundingClientRect(),
          b = el("note").getBoundingClientRect();
        check(b.top - a.bottom >= 21 && b.top - a.bottom <= 40 && a.x > 0 && a.right < 1080, "caption placement");
        tip++;
      }
      if (n === 390) cuts++;
    }
    requireValue(tip === 47 && held === 66 && cuts === 1 && touched.length === 6, "timeline", 480);
    return { frames: 480, touched, tip, held };
  });
  console.log(report);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
