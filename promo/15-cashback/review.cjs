const assert = require("node:assert/strict"), studio = require("./studio.cjs");
studio(async (page) => {
  const result = await page.evaluate(() => {
    function check(pass,label,n){if(!pass)throw Error(label+" @"+n)}
    const counters = {screens:0, taps:[], hints:[0,0], title:0, finish:0, max:[], frames:0};
    function inside(rect){
      return rect.x>=0 && rect.y>=0 && rect.right<=1080 && rect.bottom<=1920
    }
    const seen=new Set();
    const end=[...el("end").children];
    const expected={
      0:"bal0",8:"bal0",17:"bal9",35:"bal9",44:"bal18",75:"bal18",
      99:"off",104:"off",105:"sw0",108:"cart0",120:"cart12",210:"cart12",
      234:"start",237:"rate",366:"rate",387:"scrolled",393:"limit",435:"saved",557:"saved"
    };
    let legible=0;
    for(let k=0;k<762;k++){
      frame(k);
      const n=k-introFrames;
      if(n<0){
        if(k>=10 && k<=50){
          check(+el("intro").style.opacity===1 && +sel("#introCopy span").style.opacity===1,"readable intro",k);
          legible++;
        }
        if(k<60) for(const part of document.querySelectorAll("#introMark,#introCopy strong,#introCopy span")){
          const r=part.getBoundingClientRect();
          check(inside(r) && r.left>=52 && r.right<=1028,"intro margins "+r.left,k)
        }
        if(k<54) check(el("device").style.display==="none","early device",k);
        if(k>=54) check(el("device").getBoundingClientRect().top>=299.99,"phone entry",k);
        counters.frames++;
        continue;
      }
      check(el("intro").style.display==="none","late intro",k);
      const viewport=el("viewport").getBoundingClientRect();
      const z=viewport.width/390;
      if(n<570){
        const on=shots.filter(id=>el(id).style.display==="block");
        check(on.length===1&&on[0]===shot(n),"screen",n);
        if(expected[n])check(on[0]===expected[n],"picture",n);
        seen.add(on[0]);
        const box=el("device").getBoundingClientRect();
        check(Math.abs(box.left+box.width/2-540)<.01,"horizontal",n);
        check(box.height>=1499.9&&box.height<=2400.1,"T1 or P1",n);
        if([57,156,301,489].includes(n)){
          check(Math.abs(z/scale-1.6)<.001,"zoom",n);
          counters.max.push(n);
        }
        if(n>=366 && n<387){
          const y=el("high").getBoundingClientRect().top;
          check(Math.abs(y-viewport.top+z*99*ease(n,366,387))<.05,"scroll",n)
        }
        if(n===0)check(Math.abs(box.top-300)<.01,"phone height",n)
      }
      if(ring.style.display==="block"){
        const [start,x,y]=taps.find(([s])=>s<=n&&s+7.2>n);
        const rect=ring.getBoundingClientRect();
        const delta=Math.hypot(viewport.left+x*z-(rect.left+rect.width/2),viewport.top+y*z-(rect.top+rect.height/2));
        check(delta<.1 && inside(rect),"tap",n);
        if(n===start){
          counters.taps.push(k);
          check(Math.abs(rect.width-120)<.1&&+ring.style.opacity===.6,"ring",n);
        }
      }
      if(+el("pa").style.opacity>0){
        const r=el("pa").getBoundingClientRect(), first=n<342;
        check(inside(r),"callout",n);
        check(first?n>270:n>450&&n<552,"hint time",n);
        const gap=r.left-(viewport.left+z*(first?54:64));
        check(Math.abs(r.top+r.height/2-viewport.top-z*(first?219:201))<.1,"tail alignment",n);
        check(gap>=22&&gap<=40,"tail "+gap,n);
        if(+el("pa").style.opacity===1)counters.hints[+!first]++;
      }
      if(+el("title").style.opacity>0){
        check(n>=574&&n<603,"title time",n);
        for(const part of el("title").querySelectorAll("b,span"))
          check(inside(part.getBoundingClientRect()),"title length",n);
        counters.title++;
      }
      if(n>=606){
        check(+el("end").style.opacity===1,"closing card",n);
        for(const [i,child] of end.entries()){
          check(+child.style.opacity===+(n>=[606,612,630][i]),"closing timing",n);
          check(inside(child.getBoundingClientRect()),"closing bounds",n);
        }
        counters.finish++;
      }
      counters.frames++;
    }
    check(legible>=40,"reading time",legible);
    counters.screens=seen.size;
    return counters;
  });
  assert.deepEqual(result.taps,[168,300,456,498]);
  assert.equal(result.screens,41);
  assert.ok(result.hints.every(x=>x>=36));
  assert.equal(result.finish,90);
  assert.equal(result.frames,762);
  console.log(result);
}).catch(e=>{console.error(e);process.exitCode=1});
