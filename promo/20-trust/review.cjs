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
    check(document.fonts.check("700 50px Inter","Вы решаете, показывать ли отзывы"), "Inter");
    check([...document.images].every((img) => img.complete && img.naturalWidth), "assets");
    check(JSON.stringify(taps.map(([t]) => t)) === JSON.stringify(marks), "audio marks");
    check(el("end").innerText.trim().replace(/\s+/g," ") === "Korzina Вам доверяют Попробовать кабинет", "copy");
    for (; n < 990; n++) {
      frame(n);
      check(on("scene") === (n < 900) && on("end") === (n >= 900), "scene");
      check(on("pa") === ((n > 21 && n < 129) || (n > 598 && n < 665) || (n > 716 && n < 867)), "tooltip times");
      if (n >= 900) {
        [...el("end").children].forEach((node,i) => {
          const r = node.getBoundingClientRect();
          check(+node.style.opacity === +(n >= [900,906,915,924][i]), "logo phase");
          check(r.left >= 0 && r.right <= 1080, "end title width");
          if (!i && n >= 906) check(near(r.width,260), "mark");
        });
        continue;
      }
      const v = box("viewport"), p = box("device");
      const closeup = [[6,147],[235,328],[372,531],[567,680],[701,895]].find(([a,b]) => n>a && n<b);
      const switching = (n>330 && n<354) || (n>540 && n<564);
      if (!closeup && !switching) {
        check(near(p.height,1500) && near(p.top,300) && near(p.left+p.width/2,540), "T1");
      }
      if (closeup && n >= closeup[0]+15 && n <= closeup[1]-15) check(near(p.height,2400), "P1");
      const mat = new DOMMatrix(getComputedStyle(el("device")).transform);
      check(mat.a>0 && mat.a===mat.d && mat.b===0 && mat.c===0, "no tilt");
      check(on("catalog") === (n<170) && on("product") === (n>=159 && n<342), "catalog and detail");
      check(on("comments") === (n>222 && n<342), "reviews");
      check(on("purchase") === (n>=342 && n<552), "order");
      check(on("rated") === (n>=357 && n<477), "rating");
      check(on("moderation") === (n>=552), "seller");
      check(on("visible")===(n>=552 && n<594), "individual comment");
      check(on("hidden")===(n>=594 && n<688), "moderation");
      check(on("sheet")===(n>=688 && n<700), "closing");
      check(on("disable")===(n>=751 && n<781), "switch off");
      check(on("settingsOff")===(n>=781 && n<832), "saved off");
      check(on("enable")===(n>=832 && n<858), "switch on");
      if (n>=858) check(on("settingsOn") && !on("enable") && !on("settingsOff"), "saved on");
      if (n>=26 && n<129) check(on("badge") && inside("badge") && box("badge").width>269, "star highlight");
      if (n>=716 && n<867) check(on("focusSwitch") && inside("focusSwitch"), "switch focus");
      if (n>=234 && n<=330) check(inside("comments") && near(box("comments").bottom,v.bottom), "all reviews");
      if (n>=366 && n<477) check(el("rated").style.clipPath==="none","5 stars");
      if (n>=342 && n<552) {
        check(on("typed")===(n>=387 && n<477), "focused review");
        check(on("editor")===(n<477), "submit closes drawer");
        if (n>=387 && n<462) {
          const count = Math.min(19, Math.max(0, Math.floor((n-390)*.4)+1));
          check(near(parseFloat(el("caret").style.left),36+widths[count]),"12 characters per second");
          check(on("remainder")===(n<435), "finished text");
        }
        if (n>=435 && n<=465) check(!on("remainder") && on("typed"), "submission after complete text");
        if (n>=477) check(on("sent") && !on("fadeOrder"), "published status");
      }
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
        check(el("pa").scrollWidth <= el("pa").clientWidth, "label fits without clipping");
        check(sel("#pa .ok").offsetWidth === 80, "PA sign");
        const r=box("pa"), below=n>598 && n<665;
        const marker=box(n<129?"badge":"focusSwitch");
        const gap=below ? r.top-(v.top+640*v.height/768) : marker.top-r.bottom;
        check(inside("pa") && r.height<=205 && gap>=22 && gap<=40,"PA geometry");
        const ptr=r.left+(parseFloat(el("pa").style.getPropertyValue("--tip"))*r.width/el("pa").offsetWidth);
        check(near(ptr,below ? 540 : marker.left+marker.width/2), "pointer");
        const copy = n<129 ? "Покупатели видят рейтинг и отзывы" :
          below ? "Вы решаете, показывать ли отзывы" : "Рейтинг и отзывы можно включить или отключить";
        check(sel("#pa span").innerText.replace(/\s+/g," ")===copy,"caption text");
      }
    }
    return { frames:n, taps:marks, caption, duration:n/30 };
  }, marks);
  console.log(result);
}).catch(e=>{ console.error(e);process.exitCode=1 });
