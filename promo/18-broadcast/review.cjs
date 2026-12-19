// Check the whole timeline against the storyboard, independently of the encoder.
const studio = require("./studio.cjs");
studio(async (page) => {
  const report = await page.evaluate(async () => {
    const visible = (id) => getComputedStyle(el(id)).display !== "none";
    function requireValue(ok, message, n) {
      if (!ok) throw Error("frame " + n + ": " + message);
    }
    let cuts = 0,
      directTaps = 0,
      titleHeld = 0,
      hint = 0,
      tip = 0,
      touched = [],
      last = "",
      held = 0;
    for (let f = 0; f < 720; f++) {
      frame(f);
      const n = f - 240;
      if (f < 240) {
        const test = (ok, msg) => requireValue(ok, msg, f);
        test(visible("direct") && !visible("buyer"), "direct chats");
        const titleAlpha = Number(el("pivot").style.opacity);
        if (titleAlpha === 1) titleHeld++;
        test((f > 171 && f < 228) === titleAlpha > 0, "title");
        for (let i = 0; i < 3; i++) {
          const at = threads[i][2],
            c = controls[i];
          test((c.reply.style.display === "flex") === f >= at + 3, "sent reply");
          test(
            ((c.draft.style.display === "flex") === (f >= at - 19 || i === 0) && f < at + 3) ||
              (f >= at + 3 && c.draft.style.display === "none"),
            "pending reply",
          );
          if (f === at) {
            const rect = c.draft.querySelector(".send").getBoundingClientRect(),
              tap = ring.getBoundingClientRect();
            test(
              Math.abs(tap.x + 60 - rect.x - rect.width / 2) < 2 && Math.abs(tap.y + 60 - rect.y - rect.height / 2) < 2,
              "manual send tap",
            );
            directTaps++;
          }
          if (+c.paste.style.opacity > 0) {
            const rect = c.paste.getBoundingClientRect(),
              question = el("thread" + i)
                .querySelector(".question")
                .getBoundingClientRect();
            test(rect.y > question.bottom, "uncovered question");
          }
        }
        if (f >= 180 && f <= 222) test(el("pivot").scrollWidth <= 1080, "question safe");
        continue;
      }
      requireValue(!visible("direct") && +el("pivot").style.opacity === 0, "intro ends", f);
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
      if (alpha > 0 && n < 210) {
        check(n > 78 && n < 132, "seller hint timing");
        const a = el("pa").getBoundingClientRect(),
          buttonTop = el("viewport").getBoundingClientRect().top + 696 * scale;
        check(
          buttonTop - a.bottom >= 21 && buttonTop - a.bottom <= 40 && a.left > 40 && a.right < 1040,
          "button label",
        );
        hint++;
      } else if (alpha > 0) {
        check(n > 222 && n < 270, "caption window");
        const a = el("pa").getBoundingClientRect(),
          b = el("note").getBoundingClientRect();
        check(b.top - a.bottom >= 21 && b.top - a.bottom <= 40 && a.x > 0 && a.right < 1080, "caption placement");
        tip++;
      }
      if (n === 390) cuts++;
    }
    requireValue(tip === 47 && held === 66 && cuts === 1 && touched.length === 6, "timeline", 480);
    requireValue(directTaps === 3 && hint === 53 && titleHeld >= 42, "new scenes", 720);
    return {
      frames: 720,
      directTaps,
      titleHeld,
      manualAndBroadcast: [33, 84, 135, ...touched.map((t) => t[0] + 240)],
      tip,
      hint,
      held,
    };
  });
  console.log(report);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
