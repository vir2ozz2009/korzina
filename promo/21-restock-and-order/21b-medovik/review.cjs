const studio = require("./studio.cjs");
studio(async (page) => {
  const result = await page.evaluate(() => {
    const box = (id) => el(id).getBoundingClientRect();
    const verify = (ok, msg, n) => {
      if (!ok) throw Error(msg + " at frame " + n);
    };
    const eq = (value, expected, n) => verify(Math.abs(value - expected) < 0.25, value + " / " + expected, n);
    const seen = (id) => el(id).style.display !== "none";
    const log = [];
    for (let n = 0; n < 600; n++) {
      frame(n);
      verify(seen("scene") === n < 510, "end", n);
      verify(+el("title").style.opacity > 0 === (n >= 4 && n < 33), "opening", n);
      if (n === 18) verify(sel("#title div").offsetWidth < 1060, "title overflow", n);
      if (n === 40 || n === 223) eq(box("single").height, n === 40 ? 1500 : 2400, n);
      if (n === 90 || n === 282 || n === 423) {
        const r = ring.getBoundingClientRect();
        eq(r.width, 120, n);
        verify(r.x > 0 && r.right <= 1080 && r.y > 0 && r.bottom < 1920, "tap outside", n);
        log.push([n, r.x + 60, r.y + 60]);
      }
      if (n >= 105 && n < 285) verify(seen("form"), "request form", n);
      if (n >= 138 && n < 285) {
        const r = box("write");
        verify(r.left > 0 && r.right < 1080 && r.top > 0 && r.bottom < 1920, "input crop", n);
        verify(el("write").scrollHeight <= el("write").clientHeight, "input height", n);
      }
      if (n >= 223 && n < 285) verify(el("write").textContent === question, "request", n);
      if (n >= 309 && n < 510) {
        eq(box("left").height, 1180, n);
        eq(box("right").height, 1180, n);
        eq(box("right").left - box("left").right, 40, n);
        verify(box("left").left > 0 && box("right").right < 1080, "twin crop", n);
        verify(seen("seller2") === n >= 426, "price sent", n);
        verify(seen("buyer2") === n >= 432, "price received", n);
      }
      if (n >= 413 && n < 426) verify(el("sendText").textContent === reply, "price", n);
      const pa = (n > 42 && n < 90) || (n > 312 && n < 374) || (n > 435 && n < 507);
      verify(+el("pa").style.opacity > 0 === pa, "caption time", n);
      if (pa) {
        const b = box("pa");
        verify(b.left > 0 && b.right < 1080 && b.top > 0 && b.bottom < 1920, "caption crop", n);
        const screen = sel(
          "#" + (n < 90 ? "single" : n < 374 ? "left" : "right") + " .screen",
        ).getBoundingClientRect();
        const gap =
          n < 90
            ? screen.top + 708 * scale - b.bottom - 22
            : b.top - 22 - screen.top - (n < 374 ? 164 : 245) * twin;
        verify(gap >= 0 && gap < 40, "caption placement " + gap, n);
      }
      if (n >= 510)
        [...el("end").children].forEach((node, j) =>
          eq(+node.style.opacity, +(n >= [510, 516, 525, 534][j]), n),
        );
    }
    return { frames: 600, taps: log, seconds: 600 / 30 };
  });
  console.log(result);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
