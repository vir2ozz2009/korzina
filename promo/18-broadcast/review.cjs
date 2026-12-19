// Check the whole timeline against the storyboard, independently of the encoder.
const studio = require("./studio.cjs");
studio(async (page) => {
  const report = await page.evaluate(async () => {
    const visible = (id) => getComputedStyle(el(id)).display !== "none";
    function requireValue(ok, message, n) {
      if (!ok) throw Error("frame " + n + ": " + message);
    }
    let resultHint = 0,
      resultFrames = 0,
      cuts = 0,
      directTaps = 0,
      titleHeld = 0,
      hint = 0,
      tip = 0,
      touched = [],
      last = "",
      held = 0;
    for (let f = 0; f < 900; f++) {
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
      const check = (value, message) => requireValue(value, message, f);
      check(visible("scene") === n < 570, "outro");
      if (n < 570) {
        const target = n <= 315 ? "seller" : "buyer";
        const { width, height, left, top } = el(target).getBoundingClientRect();
        if ((n <= 261 || n >= 303) && (n <= 315 || n >= 327) && (n <= 438 || n >= 559)) {
          check(
            Math.abs(height - 1500) < 0.1 &&
              Math.abs(left + width / 2 - 540) < 0.1 &&
              Math.abs(top + height / 2 - 1050) < 0.1,
            "T1",
          );
        }
        if ((n >= 276 && n <= 288) || (n >= 453 && n <= 544)) check(Math.abs(height - 2400) < 0.1, "P1");
        const hit = taps.find(([s]) => s === n);
        if (hit) {
          let r = ring.getBoundingClientRect();
          check(Math.abs(r.width - 120) < 0.1 && Math.abs(r.height - 120) < 0.1, "touch ring");
          const g = sel("#" + target + " .glass").getBoundingClientRect();
          const x = ((r.left + 60 - g.left) * 390) / g.width,
            y = ((r.top + 60 - g.top) * 844) / g.height - 54;
          if (n === 396) {
            let b = sel(".actions").getBoundingClientRect();
            check(
              Math.abs((b.left + b.right) / 2 - r.left - 60) < 1 && Math.abs((b.top + b.bottom) / 2 - r.top - 60) < 1,
              "bot button",
            );
            check(sel(".actions").textContent.trim() === "Открыть товар", "product link");
          }
          if (n === 114) check(Math.hypot(x - 38, y - 554) < 1, "product option");
          if (n === 159) check(visible("pick") && x > 20 && x < 370 && Math.abs(y - 476) < 32, "berry row");
          if (n === 477) check(visible("product") && Math.hypot(x - 133, y - 732) < 1, "add to cart button");
          touched.push([n, Math.round(x), Math.round(y)]);
        }
        if (n < 315) {
          if (n >= 15 && n < 93) {
            const counter = Math.min(19, Math.max(0, Math.floor(((n - 30) * 12) / 30)));
            check(visible("type" + counter), "typing");
          }
          check(visible("photo") === (n >= 93 && n < 177), "photo");
          check(visible("pick") === (n > 117 && n < 174), "picker slide");
          check(visible("target") === (n >= 162 && n < 231), "product selected");
          check(visible("confirm") === (n >= 231 && n < 252), "confirm");
          check(visible("history") === n >= 252, "history");
        }
        if (n >= 315) {
          check(visible("note") === n >= 327, "notification");
          check(visible("product") === n < 480, "product card");
          check(visible("in-cart") === n >= 480, "cart");
          const panel = el("shop").getBoundingClientRect();
          const g = sel("#buyer .glass").getBoundingClientRect();
          if (n <= 405) check(panel.top >= g.bottom - 0.1, "no early reveal");
          if (n >= 417) {
            check(Math.abs(panel.bottom - g.bottom) < 0.1, "open card");
            const rect = el(n < 480 ? "product" : "in-cart").getBoundingClientRect();
            check(
              rect.left + (12 * rect.width) / 390 > 25 &&
                rect.right - (12 * rect.width) / 390 < 1055 &&
                rect.bottom < 1760,
              "visible cart controls",
            );
          }
          if (n >= 480) resultFrames++;
        }
      } else {
        const children = [...el("end").children];
        check(
          children.every((c, i) => +c.style.opacity === +(n >= [570, 576, 585, 594][i])),
          "outro timing",
        );
        if (n >= 594) {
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
      if (alpha > 0 && n < 315) {
        check(n > 60 && n < 111, "seller hint timing");
        const a = el("pa").getBoundingClientRect(),
          buttonTop = el("viewport").getBoundingClientRect().top + 696 * scale;
        check(
          buttonTop - a.bottom >= 21 && buttonTop - a.bottom <= 40 && a.left > 40 && a.right < 1040,
          "button label",
        );
        hint++;
      } else if (alpha > 0 && n >= 480) {
        const a = el("pa").getBoundingClientRect(),
          b = el("in-cart").getBoundingClientRect();
        const gap = b.top + (b.height * 708) / 768 - a.bottom;
        check(n > 489 && n < 543 && gap > 21 && gap < 40 && a.top > b.top + (b.height * 615) / 768, "cart caption");
        resultHint++;
      } else if (alpha > 0) {
        check(n > 327 && n < 396, "caption window");
        const a = el("pa").getBoundingClientRect(),
          b = el("note").getBoundingClientRect();
        check(b.top - a.bottom >= 21 && b.top - a.bottom <= 40 && a.x > 0 && a.right < 1080, "caption placement");
        tip++;
      }
      if (n === 570) cuts++;
    }
    requireValue(
      tip === 68 && held === 66 && cuts === 1 && touched.length === 8 && resultFrames === 90 && resultHint === 53,
      "timeline",
      900,
    );
    requireValue(directTaps === 3 && hint === 50 && titleHeld >= 42, "new scenes", 900);
    return {
      frames: 900,
      resultHint,
      resultFrames,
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
