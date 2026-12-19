const assert = require("node:assert/strict");
const studio = require("./studio.cjs");

studio(async page => {
  const result = await page.evaluate(() => {
    const near = (a, b) => Math.abs(a - b) < 1.5;
    const check = (ok, reason) => { if (!ok) throw Error(reason); };
    const rect = e => e.getBoundingClientRect();
    const visible = id => el(id).offsetWidth > 0;
    const ringFrames = [], states = new Map([
      [0, "order"], [59, "order"], [72, "edit"], [98, "catalog"],
      [122, "catalog"], [123, "chosen"], [149, "chosen"], [161, "added"],
      [228, "added"], [240, "changed"], [272, "changed"], [273, "saving"],
      [291, "saved"], [327, "saved"], [342, "telegram"], [368, "telegram"],
      [380, "seller"], [495, "seller"],
    ]);
    const before = [30,84,120,228,270,366];
    // Button bounds in the original 390px viewport, including the 50px status bar.
    const buttons = new Map([
      [30, [12,762,366,52]], [84, [28,472,334,44]], [120, [326,359,44,44]],
      [228, [120,432,36,44]], [270, [12,754,366,60]], [366, [13,684,362,50]]
    ]);
    const hintsShown = new Set();
    check(document.images.length > 0 && [...document.images].every(i => i.complete && i.naturalWidth), "screens");
    check(document.fonts.check("700 112px Inter", "Покупатель"), "Inter");
    for (let n = 0; n < 636; n++) {
      frame(n);
      if (states.has(n)) check(visible(states.get(n)), "state " + n);
      if (n === 0) {
        const r = rect(el("buyer"));
        check(near(r.height,1500) && near(r.top,300) && near(r.left + r.width/2,540), "T1");
      }
      if ([183,303,430].includes(n)) {
        check(near(rect(el(n === 430 ? "merchant" : "buyer")).height, 2400), "zoom " + n);
      }
      if (ring.isConnected && near(rect(ring).width,120)) {
        ringFrames.push(n);
        const [x,y,w,h] = buttons.get(n);
        const box = rect(ring.parentElement), tap = rect(ring), k = box.width/390;
        const tx = (tap.left + tap.width/2 - box.left)/k;
        const ty = (tap.top + tap.height/2 - box.top)/k;
        check(tx>=x && tx<=x+w && ty>=y && ty<=y+h, "tap out of bounds " + n);
      }
      const pa = el("pa");
      if (+pa.style.opacity) {
        const a = rect(pa);
        const msg = sel("#pa span").textContent;
        check(a.left >= 0 && a.top >= 0 && a.right <= 1080 && a.bottom <= 1920, "caption " + n);
        const rightText = n>240 && n<282 ? "Можно и убрать" : n>390 && n<480 ? "Вы видите сразу" : "";
        check(rightText === msg, "label " + n);
        hintsShown.add(msg);
      }
      if (+el("title").style.opacity) {
        check(n>=513 && n<546, "title time " + n);
        for(const line of document.querySelectorAll("#title span")){
          const b = rect(line);
          check(b.width < 1080 && b.left >= 0 && b.right <= 1080, "title bounds");
        }
      }
      if (n>=546) {
        check(+el("end").style.opacity===1 && !visible("scene"), "end " + n);
        const elements = [...el("end").children].filter(e => +e.style.opacity);
        check(elements.length === (n<552 ? 1 : n<570 ? 2 : 3), "end timing " + n);
      }
    }
    check(JSON.stringify(before) === JSON.stringify(ringFrames), "tap timing");
    return { frames:636, taps:ringFrames, captions:[...hintsShown] };
  });
  assert.equal(result.captions.length, 2);
  console.log(result);
}).catch(err => {console.error(err); process.exitCode = 1;});
