const studio = require("./studio.cjs");
studio(async (page) => {
  const result = await page.evaluate(() => {
    const box = (id) => el(id).getBoundingClientRect();
    const eq = (value, expected, n) => {
      if (Math.abs(value - expected) > 0.2) throw Error([n, value, expected].join(" / "));
    };
    const verify = (ok, msg, n) => {
      if (!ok) throw Error(msg + " at frame " + n);
    };
    const seen = (id) => el(id).style.display !== "none";
    const log = [];
    for (let n = 0; n < 636; n++) {
      frame(n);
      verify(seen("scene") === n < 546, "end", n);
      verify(+el("title").style.opacity > 0 === (n >= 4 && n < 33), "opening", n);
      if (n === 18) verify(sel("#title div").offsetWidth < 1060, "title overflow", n);
      if (n === 40 || n === 111) {
        eq(box("fruit").height, n === 40 ? 1500 : 2400, n);
      }
      if (n === 66 || n === 354 || n === 427 || n === 495) {
        const r = ring.getBoundingClientRect();
        eq(r.width, 120, n);
        verify(r.x > 0 && r.right <= 1080 && r.y > 0 && r.bottom < 1920, "tap outside", n);
        log.push([n, r.x + 60, r.y + 60]);
      }
      if (n >= 69 && n < 72) verify(seen("waiting"), "restock", n);
      if (n >= 72 && n < 186) verify(seen("confirmed"), "notice", n);
      if (n === 245) eq(box("stock").height, 2400, n);
      if (n >= 354 && n < 546) {
        eq(box("left").height, 1180, n);
        eq(box("right").height, 1180, n);
        eq(box("right").left - box("left").right, 40, n);
        verify(box("left").left > 0 && box("right").right < 1080, "twin crop", n);
      }
      const pa = (n > 210 && n < 294) || (n > 366 && n < 426);
      verify(+el("pa").style.opacity > 0 === pa, "caption time", n);
      if (pa) {
        const b = box("pa");
        verify(b.left > 0 && b.right < 1080 && b.top > 0 && b.bottom < 1920, "caption crop", n);
        if (n < 294) {
          const r = sel("#stock .screen").getBoundingClientRect();
          const gap = b.top - 22 - r.top - (438 * r.width) / 390;
          verify(gap >= 0 && gap < 40, "caption placement", n);
        } else {
          const gap = box("form").top - b.bottom - 22;
          verify(gap >= 0 && gap < 40, "sheet placement", n);
        }
      }
      if (n === 426) verify(el("write").textContent === question, "request", n);
      if (n === 492) verify(el("sendText").textContent === reply, "price", n);
      if (n >= 438 && n < 546) verify(seen("chatLeft"), "arrival", n);
      if (n >= 510 && n < 546) verify(seen("buyer2"), "received", n);
      if (n >= 546)
        [...el("end").children].forEach((node, j) =>
          eq(+node.style.opacity, +(n >= [546, 552, 561, 570][j]), n),
        );
    }
    return { frames: 636, taps: log, seconds: 636 / 30 };
  });
  console.log(result);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
