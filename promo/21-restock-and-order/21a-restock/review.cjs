const studio = require("./studio.cjs");
studio(async (page) => {
  const result = await page.evaluate(() => {
    const box = (id) => el(id).getBoundingClientRect();
    const assert = (ok, msg, n) => {
      if (!ok) throw Error(msg + " · " + n);
    };
    const close = (x, y, n) => assert(Math.abs(x - y) < 0.15, x + " vs " + y, n);
    const visible = (id) => el(id).style.display !== "none";
    const events = [];
    for (let n = 0; n < 798; n++) {
      frame(n);
      assert(visible("scene") === n < 708, "End card", n);
      assert(+el("title").style.opacity > 0 === (n >= 4 && n < 51), "Opening title", n);
      if (n === 30) assert(sel("#title div").offsetWidth < 1032, "Title overflow", n);
      if (n === 78 || n === 150) close(box("fruit").height, n === 78 ? 1500 : 2400, n);
      if (n === 283 || n === 362) close(box("seller").height, n === 283 ? 1500 : 2400, n);
      if (n === 537 || n === 659) close(box("buyer").height, 2400, n);
      if (n >= 177 && n < 180) assert(visible("waiting"), "Waiting", n);
      if (n >= 180 && n < 252) assert(visible("confirmed"), "Receipt", n);
      if (n === 335) assert(+el("countHalo").style.opacity === 1, "Count", n);
      if (n === 530)
        assert(
          +el("note").style.opacity === 1 && el("note").innerText.includes("Привезли: Клубника"),
          "Bot message",
          n,
        );
      if (n >= 606 && n < 708) assert(visible("shop") && visible("added") === n >= 651, "Stock and cart", n);
      const target = n === 174 ? "askHalo" : n === 591 ? "open" : n === 648 ? "available" : null;
      if (target) {
        const r = ring.getBoundingClientRect();
        close(r.width, 120, n);
        const x = r.x + 60,
          y = r.y + 60;
        const a = box(target);
        const tx = n === 648 ? a.x + (a.width * 133) / 390 : a.x + a.width / 2;
        const ty = n === 648 ? a.y + (a.height * 732) / 768 : a.y + a.height / 2;
        assert(Math.abs(tx - x) < 2 && Math.abs(ty - y) < 2, "Tap misses " + target, n);
        events.push([n, target, x, y]);
      }
      const tag = explain.find(([lo, hi]) => n > lo && n < hi);
      assert(+el("pa").style.opacity > 0 === !!tag, "Caption time", n);
      if (tag) {
        const rect = box("pa"),
          dest = sel(tag[2]).getBoundingClientRect();
        assert(rect.x > 0 && rect.right < 1080 && rect.top > 0 && rect.bottom < 1920, "Caption edges", n);
        const gap = tag[3] ? dest.top - rect.bottom : rect.top - dest.bottom;
        assert(gap >= 22 && gap <= 40, "Pointer position", n);
      }
      if (n >= 708)
        [...el("end").children].forEach((node, j) =>
          close(+node.style.opacity, +(n >= [708, 714, 723, 732][j]), n),
        );
    }
    return { events, frames: 798, duration: 798 / 30 };
  });
  console.log(result);
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
