// Run in a separate browser after loading the same local assets as the movie renderer.
const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  studio = require("./studio.cjs");
studio(async (page) => {
  const info = await page.evaluate(() => {
    const errors = [];
    const check = (ok, msg) => {
      if (!ok && errors.length < 20) errors.push(msg);
    };
    const active = (node) => node.getClientRects().length > 0 && +getComputedStyle(node).opacity > 0.01;
    const expected = [
      [170, "packing0"],
      [189, "packing1"],
      [238, "packing2"],
      [305, "review"],
      [316, "order"],
      [360, "paid"],
      [428, "team"],
      [469, "dima"],
      [550, "roles"],
      [599, "manager"],
      [624, "confirm"],
      [670, "after"],
      [802, "audit"],
    ];
    const dwell = panels.map(() => 0);
    const highlights = [];
    let introFrames = 0,
      finalFrames = 0,
      endstate = "";
    const tapsChecked = [];
    for (let n = 0; n < 942; n++) {
      frame(n);
      check(document.body.scrollWidth === 1080 && document.body.scrollHeight === 1920, "overflow " + n);
      check(n < 852 === active(el("scene")), "end " + n);
      if (n < 124) {
        const q = el("headline"),
          sub = el("sub");
        check(
          q.textContent.includes("сотрудники?") && q.offsetHeight < 315 && sub.offsetHeight < 170,
          "opening wraps " + n,
        );
        if (sub.style.opacity === "1") introFrames++;
      }
      for (const [f, id] of expected)
        if (f === n)
          check(active(el(id)) && el(id).naturalWidth === 1170 && el(id).naturalHeight === 2304, id + " frame " + n);
      const visible = shots.filter(([id]) => active(el(id)));
      check(visible.length <= 2, "too many phones " + n);
      if (n >= 145 && n < 852) check(visible.length > 0, "no phone " + n);
      for (const [id] of visible) {
        const rect = el(id).getBoundingClientRect();
        check(Math.abs(rect.left + rect.right - 1080) < 0.2, "phone alignment " + n);
      }
      const shown = panels.map((_, i) => el("cap" + i)).filter(active);
      check(shown.length <= 1, "collision " + n);
      for (const panel of shown) {
        const b = panel.getBoundingClientRect();
        check(b.left > 48 && b.right < 1032 && b.top > 32 && b.bottom < 1850, "card outside " + n);
        if (panel.style.opacity === "1") {
          const i = +panel.id.slice(-1);
          dwell[i]++;
          for (const item of panel.querySelectorAll("strong,.detail,.limit span")) {
            const r = document.createRange();
            r.selectNodeContents(item);
            const m = r.getBoundingClientRect();
            check(
              m.left >= b.left + 20 && m.right <= b.right - 20 && m.bottom < b.bottom - 20,
              "text outside " + panel.id + " " + n,
            );
          }
        }
      }
      for (const [f, x, y, id] of taps)
        if (n === f) {
          const box = ring.getBoundingClientRect();
          check(
            ring.isConnected &&
              Math.abs(box.width - 120) < 0.3 &&
              box.left > 0 &&
              box.right < 1080 &&
              box.top > 85 &&
              box.bottom < 1820,
            "tap " + n,
          );
          const vp = sel("#" + id + " .viewport").getBoundingClientRect();
          check(
            Math.abs(box.left + 60 - vp.left - (x * vp.width) / 390) < 0.3 &&
              Math.abs(box.top + 60 - vp.top - (y * vp.height) / 768) < 0.3,
            "wrong target " + n,
          );
          for (const p of shown) {
            const b = p.getBoundingClientRect();
            check(box.bottom < b.top || box.top > b.bottom, "hidden tap " + n);
          }
          tapsChecked.push(n);
        }
      if (spot.isConnected && spot.style.opacity === "1") {
        const r = spot.getBoundingClientRect();
        check(r.left >= 1 && r.top >= 0 && r.right <= 1079 && r.bottom < 1890, "highlight outside " + n);
        for (const p of shown) {
          let b = p.getBoundingClientRect();
          check(b.bottom < r.top || r.bottom < b.top, "hidden highlight " + n);
        }
        highlights.push(n);
      }
      if (n >= 876) {
        const state = el("end").outerHTML + el("ground").style.background;
        if (!endstate) endstate = state;
        check(state === endstate && Array.from(el("end").children).every(active), "outro " + n);
        finalFrames++;
      }
    }
    return {
      errors,
      tapsChecked,
      introFrames,
      dwell,
      highlights: highlights.length,
      finalFrames,
      matched: expected.length,
    };
  });
  console.log(JSON.stringify(info));
  assert.deepEqual(info.errors, []);
  assert(info.introFrames >= 100 && info.finalFrames === 66 && info.dwell.every((n) => n >= 60));
  const cueList = fs
    .readFileSync("music.py", "utf8")
    .match(/^TAPS = \(([^)]+)\)/m)[1]
    .split(",")
    .map(Number);
  assert.deepEqual(info.tapsChecked, cueList);
  assert.equal(cueList.length, 9);
  console.log("942 frames checked, timing and visible controls OK");
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
