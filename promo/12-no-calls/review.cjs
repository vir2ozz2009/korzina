const studio = require("./studio.cjs");
const music = require("fs").readFileSync("music.py", "utf8");
const cues = (name) =>
  music
    .match(new RegExp(name + " = \\(([^)]+)\\)"))[1]
    .split(",")
    .map(Number);
studio(async (page) => {
  const result = await page.evaluate(
    ([hits, bells]) => {
      let n = 0,
        frames = 0;
      function check(ok, what) {
        if (!ok) throw Error("Frame " + n + " / " + what);
      }
      const rect = (q) => sel(q).getBoundingClientRect();
      const isVisible = (q) => !!sel(q) && rect(q).width > 0 && +getComputedStyle(sel(q)).opacity > 0.05;
      const close = (a, b) => Math.abs(a - b) < 0.25;
      function safe(q, pad = 0) {
        const b = rect(q);
        check(
          b.left >= pad && b.top >= pad && b.right <= 1080 - pad && b.bottom <= 1920 - pad,
          "out of frame " + q + " " + JSON.stringify(b),
        );
      }
      const active = [
        [204, 225, "packing"],
        [242, 276, "menu"],
        [294, 317, "picker"],
        [333, 351, "quantity"],
        [367, 385, "draft"],
        [390, 404, "sent"],
        [455, 501, "proposal"],
        [504, 511, "pending"],
        [512, 661, "accepted"],
        [684, 706, "time-open"],
        [710, 749, "time-selected"],
        [773, 792, "time-request"],
        [815, 858, "timeProposal"],
        [862, 894, "timeAccepted"],
        [916, 1069, "time-final"],
        [1084, 1097, "dialog0"],
        [1103, 1259, "dialog1"],
        [1170, 1259, "dialog2"],
      ];
      check(innerWidth === 1080 && innerHeight === 1920 && devicePixelRatio === 1, "viewport");
      check(
        [...document.images].every((i) => i.naturalWidth > 0),
        "images",
      );
      check(JSON.stringify(taps.map((t) => t[0])) === JSON.stringify(hits), "click audio");
      check(JSON.stringify(bells) === "[26,55,84,417,1162]", "notifications");
      check(el("title").innerText.replace(/\s+/g, " ") === "Без звонков и долгих переписок", "title");
      check(sel("#end span").innerText === "Всё по заказу — в одном месте", "CTA");
      const seen = new Set();
      for (n = 0; n < 1350; n++) {
        frame(n);
        frames++;
        const timeTitle = n >= 565 && n <= 609;
        const chatTitle = n >= 970 && n <= 1026;
        if (timeTitle || chatTitle) {
          const id = timeTitle ? "#timeBridge" : "#chatBridge";
          safe(id, 55);
          check(+sel(id).style.opacity === 1 && +sel("#veil").style.opacity === 1, "reading time");
          check(!isVisible("#action") && !sel(".focus") && !sel("#ring"), "uncluttered transition");
        }
        if ((n < 552 || n > 621) && (n < 957 || n > 1038)) {
          check(!isVisible("#timeBridge") && !isVisible("#chatBridge") && !isVisible("#veil"), "clear order");
        }

        if (n < 123)
          for (let i = 0; i < 3; i++) {
            if (n > bells[i] + 8) {
              safe("#q" + i, 25);
              check(rect("#q" + i + " p").height < 55, "line wrap");
            }
          }
        if (n >= 139 && n < 181) {
          safe("#title");
          check(isVisible("#title"), "opening");
        }
        for (const [a, b, id] of active) if (n >= a && n <= b) check(isVisible("#" + id), id);
        if ((n >= 201 && n < 406) || (n >= 815 && n < 894)) {
          const [id, img] = n < 406 ? ["#pack", "#packingShot"] : ["#approve", "#salesTime"];
          const g = rect(id + " .glass");
          const pic = Array.from(sel(img).querySelectorAll("img")).find((e) => e.getBoundingClientRect().width > 0);
          check(close(pic.getBoundingClientRect().top - g.top, (g.width / 390) * 54), "safe top");
        }
        const event = taps.find(([start]) => n >= start && n < start + 7.2);
        check(Boolean(sel("#ring")) === !!event, "ring");
        if (event) {
          const [at, id, x, y] = event,
            g = rect("#" + id + " .glass"),
            r = rect("#ring");
          const k = g.width / 390;
          check(
            close(r.left + r.width / 2, g.left + x * k) && close(r.top + r.height / 2, g.top + y * k),
            "tap position",
          );
          check(close(r.width, 120 - 40 * clamp((n - at) / 4.5)), "ring size");
          safe("#ring");
        }
        if (isVisible("#action")) {
          safe("#action", 35);
          seen.add(sel("#action span").innerText);
        }
        for (const f of document.querySelectorAll(".focus")) {
          if (+f.style.opacity < 0.35) continue;
          const box = f.getBoundingClientRect();
          check(
            box.left > 0 && box.right < 1080 && box.bottom < 1920 && box.top > 210,
            "highlight " + JSON.stringify(box),
          );
        }
        if (n >= 244 && n <= 276) {
          const b = rect("#menu"),
            f = rect("#pack .hot");
          check(close(f.y + f.height / 2, b.y + (b.width * 722) / 390), "Заменить");
        }
        if (n === 858) {
          const b = rect("#timeProposal"),
            f = rect("#approve .focus");
          check(close(f.y + f.height / 2, b.y + (b.width * 327) / 390), "Подходит");
        }
        check(isVisible("#end") === n >= 1260, "closing time");
        if (n >= 1260)
          for (const [i, e] of [...el("end").children].entries()) {
            check(+e.style.opacity > 0 === n >= [1260, 1266, 1275, 1284][i], "closing sequence");
            check(e.getBoundingClientRect().left > 40 && e.getBoundingClientRect().right < 1040, "closing bounds");
          }
      }
      check(seen.size === 6, "role captions");
      return { frames, clicks: taps.length, notifications: bells.length, captions: [...seen] };
    },
    [cues("TAPS"), cues("NOTICES")],
  );
  console.log(result);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
