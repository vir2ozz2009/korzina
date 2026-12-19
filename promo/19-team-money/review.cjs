// Measure the composited geometry in the same viewport as the renderer.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const studio = require("./studio.cjs");
studio(async (page) => {
  const report = await page.evaluate(() => {
    const requireThat = (fn, n, msg) => {
      if (!fn) throw new Error(n + ": " + msg);
    };
    const seen = new Set(),
      texts = new Set(),
      zooms = new Set();
    const touches = [];
    let lastTap = false,
      titleDuration = 0;
    for (let n = 0; n < 942; n++) {
      frame(n);
      const final = n >= 852;
      const active = (o) => +o.style.opacity > 0;
      const hint = active(el("pa")),
        question = active(el("title"));
      const check = (cond, msg) => requireThat(cond, n, msg);
      check(active(el("end")) === final, "end");
      check(+hint + +question + +final <= 1, "caption overlap");
      if (final) {
        [...el("end").children].forEach((node, i) => {
          check(active(node) === n >= [852, 858, 867, 876][i], "end timing");
          const r = node.getBoundingClientRect();
          check(r.x > 27 && r.right < 1053 && r.y > 0 && r.bottom < 1920, "clipped end card");
        });
        check(!ring.isConnected, "tap at end");
        continue;
      }
      if (question) {
        titleDuration++;
        check(n >= 135 && n < 188, "question time");
        check(el("title").innerText.replace(/\s+/g, " ") === "А как скрыть раздел «Деньги»?", "question");
        check(el("title").offsetHeight <= 262, "question wrapped");
      }
      check(hint === ((n > 251 && n < 307) || (n > 552 && n < 618) || (n > 732 && n < 839)), "hint timing");
      if (hint) {
        const r = el("pa").getBoundingClientRect();
        check(r.x > 20 && r.right < 1060 && r.top > 0 && r.bottom < 1920, "caption margins");
        const tip = parseFloat(el("pa").style.getPropertyValue("--tip"));
        check(tip >= 60 && tip + 60 <= el("pa").offsetWidth, "hint arrow");
        texts.add(sel("#pa span").innerText);
      }
      let visible = 0;
      for (const [id, content] of shots) {
        const p = el(id);
        if (getComputedStyle(p).display === "none") continue;
        const r = p.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= 1920) continue;
        visible++;
        const m = new DOMMatrix(getComputedStyle(p).transform);
        check(m.b === 0 && m.c === 0 && Math.abs(m.a - m.d) < 1e-4, "phone tilted");
        check(Math.abs(r.x + r.width / 2 - 540) < 0.1, "phone off centre");
        const z = r.height / 1500;
        check(z >= 0.999 && z < 1.601, "camera limits");
        if (z > 1.599) zooms.add(id);
        for (const name of content) if (el(name).style.display === "block") seen.add(name);
        if (id === "chat" && n < 122) {
          const first = el("request").getBoundingClientRect(),
            second = el("access").getBoundingClientRect();
          check(first.left > 35 && first.right < 1045, "first message");
          seen.add("request");
          if (+el("access").style.opacity > 0) {
            check(second.left > 35 && second.right < 1045 && second.bottom < first.top, "second message");
            seen.add("access");
          }
        }
        if (id === "staff" && el("drawer").style.display === "block") seen.add(n < 249 ? "olga-off" : "olga-on");
      }
      check(visible > 0, "empty scene");
      if (ring.isConnected && !lastTap) {
        touches.push(n);
        const b = ring.getBoundingClientRect();
        check(Math.abs(b.width - 120) < 0.1 && Math.abs(+ring.style.opacity - 0.6) < 0.001, "tap size");
        check(b.x >= 0 && b.right <= 1080 && b.y >= 0 && b.bottom <= 1920, "tap clipped");
      }
      lastTap = ring.isConnected;
    }
    return { frames: 942, seen: [...seen], texts: [...texts], zooms: [...zooms], touches, titleDuration };
  });
  assert.deepEqual(report.zooms, ["staff", "owner", "history", "picker"]);
  assert.deepEqual(report.texts, ["Деньги — только вам", "Оплата подтверждена", "Ольга собирает заказ"]);
  assert.deepEqual(report.touches, [212, 246, 313, 343, 373, 393, 411, 498, 534, 758, 790]);
  const soundtrack = fs.readFileSync("music.py", "utf8");
  assert.equal(soundtrack.includes("TAPS = (" + report.touches.join(", ") + ")"), true);
  assert.deepEqual(report.seen, [
    "request",
    "access",
    "team",
    "olga-off",
    "olga-on",
    "saveDialog",
    "cart",
    "checkout",
    "chosen",
    "upload",
    "pending",
    "sent",
    "money",
    "order",
    "paid",
    "operations",
    "packing0",
    "packing1",
    "packing2",
  ]);
  assert.equal(report.titleDuration, 50);
  console.log(report);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
