const fs = require("node:fs");
const marks = JSON.parse("[" + fs.readFileSync("music.py", "utf8").match(/TAPS = \((.+)\)/)[1] + "]");
require("./studio.cjs")(async (page) => {
  const result = await page.evaluate((marks) => {
    let n = 0, caption = 0;
    const box = (id) => el(id).getBoundingClientRect();
    const check = (condition, key) => {
      if (!condition) throw new Error("frame " + n + " / " + key);
    };
    const near = (a, b) => Math.abs(a - b) < .15;
    const on = (id) => el(id).getClientRects().length > 0 && Number(getComputedStyle(el(id)).opacity) > 0;
    const inside = (id) => {
      const r = box(id);
      return r.left >= 0 && r.top >= 0 && r.right <= 1080 && r.bottom <= 1920;
    };
    check(innerWidth === 1080 && innerHeight === 1920, "viewport");
    check(document.fonts.check("700 50px Inter","Показ решаете вы"), "Inter");
    check([...document.images].every((img) => img.complete && img.naturalWidth), "assets");
    check(JSON.stringify(taps.map(([t]) => t)) === JSON.stringify(marks), "audio marks");
    check(el("end").innerText.trim().replace(/\s+/g," ") === "Korzina Вам доверяют Попробовать кабинет", "copy");
    for (; n < 540; n++) {
      frame(n);
      check(on("scene") === (n < 450) && on("end") === (n >= 450), "scene");
      check(on("pa") === (n > 378 && n < 438), "tooltip times");
      if (n >= 450) {
        [...el("end").children].forEach((node,i) => {
          const r = node.getBoundingClientRect();
          check(+node.style.opacity === +(n >= [450,456,465,474][i]), "logo phase");
          check(r.left >= 0 && r.right <= 1080, "end title width");
          if (!i && n >= 456) check(near(r.width,260), "mark");
        });
        continue;
      }
      const v = box("viewport"), p = box("device");
      const closeup = [[9,51],[252,318],[378,438]].find(([a,b]) => n>a && n<b);
      const switching = (n>210 && n<234) || (n>330 && n<354);
      if (!closeup && !switching) {
        check(near(p.height,1500) && near(p.top,300) && near(p.left+p.width/2,540), "T1");
      }
      if (closeup && n >= closeup[0]+15 && n <= closeup[1]-15) check(near(p.height,2400), "P1");
      const mat = new DOMMatrix(getComputedStyle(el("device")).transform);
      check(mat.a>0 && mat.a===mat.d && mat.b===0 && mat.c===0, "no tilt");
      check(on("catalog") === (n<80) && on("product") === (n>=69 && n<222), "catalog and detail");
      check(on("comments") === (n>132 && n<222), "reviews");
      check(on("purchase") === (n>=222 && n<342), "order");
      check(on("rated") === (n>=237 && n<342), "rating");
      check(on("moderation") === (n>=342) && on("hidden") === (n>=369), "moderation");
      if (n>=144 && n<=210) check(inside("comments") && near(box("comments").bottom,v.bottom), "all reviews");
      if (n>=246 && n<=330) check(el("rated").style.clipPath==="none","5 stars");
      const touch = taps.find(([f])=> n>=f && n<f+7.2);
      check(!!sel("#ring") === !!touch, "touch");
      if (touch) {
        const [start,x,y] = touch;
        const r=box("ring");
        check(near(r.width,120-40*clamp((n-start)/4.5)) && inside("ring"), "ring radius");
        check(near(r.left+r.width/2,v.left+x*v.width/390) && near(r.top+r.height/2,v.top+y*v.height/768),"touch location");
      }
      if (on("pa")) {
        caption++;
        const r=box("pa"), gap=r.top-(v.top+640*v.height/768);
        check(inside("pa") && r.height<=125 && gap>=22 && gap<=40,"PA geometry");
        check(sel("#pa span").innerText==="Показ решаете вы","PA text");
      }
    }
    return { frames:n, taps:marks, caption, duration:n/30 };
  }, marks);
  console.log(result);
}).catch(e=>{ console.error(e);process.exitCode=1 });
