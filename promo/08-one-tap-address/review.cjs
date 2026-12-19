const studio = require("./studio.cjs");
studio(async (page) => {
  const result = await page.evaluate(() => {
    const rect = (id) => el(id).getBoundingClientRect(),
      on = (id) => el(id).style.display !== "none",
      opacity = (id) => Number(getComputedStyle(el(id)).opacity),
      require = (v, msg) => {
        if (!v) throw new Error(msg);
      },
      center = (id) => rect(id).left + rect(id).width / 2;
    let stamps = [],
      labels = [],
      cameraScale = [],
      shift = 0,
      mark,
      closest = Infinity;
    for (let n = 0; n < 636; n++) {
      const must = (ok, label) => require(ok, [n, label].join(" "));
      frame(n);
      must(on("scene") === n < 546, "scene boundary");
      must(opacity("end") === +(n >= 546), "final plate");
      [...el("end").children].forEach((e, i) =>
        must(+e.style.opacity === +(n >= [546, 552, 561, 570][i]), "plate order"),
      );
      if (n >= 546) {
        must(!ring.isConnected, "ring on final");
        continue;
      }
      const r = rect("device");
      must(Math.abs(center("device") - 540) < 0.1 && r.height >= 1499.99 && r.height <= 2400.01, "phone position");
      if (r.height > 2399) cameraScale.push(n);
      must(Math.abs(r.height / r.width - 870 / 416) < 0.001, "phone ratio");
      must(opacity("title") === 0 || (n >= 4 && n < 33), "title timing");
      for (const d of document.querySelectorAll("#title div")) {
        const line = d.getBoundingClientRect();
        must(line.left >= 32 && line.right <= 1048, "title width");
      }
      if (opacity("ps") > 0) {
        labels.push(n);
        const hint = rect("ps"),
          p = rect("content"),
          s = p.width / 390;
        const offset = p.top + 630.19 * s - hint.bottom;
        must(hint.left > 60 && hint.right < 1020 && offset >= 14 && offset <= 25 && on("found"), "label position");
        closest = Math.min(closest, hint.top - (p.top + 554.19 * s));
      }
      if (n === 66) must(el("type").textContent.endsWith("сд"), "typo");
      if (n === 67) must(el("type").textContent.endsWith("сд"), "typo hold");
      if (n === 68) must(el("type").textContent.endsWith("ос"), "backspace");
      if (n === 94) must(el("type").textContent === "ул. Новослободская, д. 2…", "input");
      if (n === 134) must(el("type").textContent === "", "reset");
      if (n === 150)
        must(rect("keyboard").top >= sel(".glass").getBoundingClientRect().bottom - 0.1, "keyboard exit");
      if (n >= 216 && n < 435) {
        must(on("found") && rect("found").width > 0 && !el("mapCredit"), "immediate address and original drawing");
        must(!!opacity("point") === n >= 216, "marker timing");
        const blocks = rect("blocks"),
          point = rect("point");
        must(Math.abs(((center("point") - blocks.left) / blocks.width) * 486 - 243) < 0.05, "marker not attached");
        if (n === 378) mark = center("point");
        if (n === 408) shift = center("point") - mark;
      }

      if (n >= 55 && n < 128) must(opacity("problem") === 1, "cross during handwriting");
      if (n >= 105 && n < 128)
        must(opacity("strike") === 1 && +sel("#strike path").style.strokeDashoffset === 0, "strike complete");
      if (n >= 154 && n <= 202) {
        const focus = rect("focusButton"),
          sheet = rect("sheet"),
          s = rect("content").width / 390;
        must(opacity("spot") > 0.6 && opacity("focusButton") === 1 && focus.width > 900, "geolocation spotlight");
        must(
          Math.abs(center("focusButton") - 540) < 0.1 &&
            Math.abs(focus.top + focus.height / 2 - sheet.top - 198 * s) < 0.25,
          "same control",
        );
        must(focus.left > 45 && focus.right < 1035 && focus.top > 950 && focus.bottom < 1320, "button safe area");
      }
      if (n === 219)
        must(!!opacity("point") && on("found") && rect("mapBox").top > 0, "map and address after tap");
      if (n === 447 || n === 459) must(rect("finish").top > rect("content").top && on("finish"), "details");
      if (n >= 474) must(on("ready") && !on("finish") && !on("mapPanel") && !on("before"), "checkout");
      if (ring.isConnected && Math.abs(rect("ring").width - 120) < 0.2) {
        stamps.push(n);
        const target = { 202: 674, 432: 688, 459: 728.5, 510: 726 }[n],
          rr = rect("ring");
        must(
          Math.abs(center("ring") - 540) < 0.4 &&
            Math.abs(rr.top + 60 - rect("content").top - target * (rect("content").width / 390)) < 0.4,
          "tap coordinates",
        );
      }
    }
    require(stamps.join() === "202,432,459,510", "touches");
    require(closest > 3, "caption overlaps delivery");
    require(Math.abs(shift - 60) < 0.2, "map displacement");
    require(labels.join() === Array.from({ length: 107 }, (_, k) => 241 + k).join(), "caption timing");
    require(cameraScale.includes(222) && cameraScale.includes(295), "zoom");
    return { frames: 636, taps: stamps, caption: [labels[0], labels.at(-1)], nearestTextGap: closest, pan: shift };
  });
  console.log(result);
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
