const studio = require("./studio.cjs");
studio(async page => {
  const report = await page.evaluate(() => {
    const box = id => el(id).getBoundingClientRect();
    const on = id => el(id).style.display !== "none";
    const visible = id => Number(el(id).style.opacity) > 0;
    const verify = (ok, message, n) => { if (!ok) throw Error(message+" at frame "+n); };
    const equal = (a,b,n) => verify(Math.abs(a-b)<.25, a+" vs "+b, n);
    const inside = r => r.left>=0 && r.top>=0 && r.right<=1080 && r.bottom<=1920;
    const events = [];
    for (let n=0; n<756; n++) {
      frame(n);
      verify(on("scene")===(n<636),"phones",n);
      if (n===12 || n===116 || n===620) equal(box(n===12?"opening":n===116?"seller":"order").height,1500,n);
      if (n===55 || n===174 || n===414) equal(box(n===55?"opening":"seller").height,2400,n);
      if (n>=456 && n<=540) {
        const a = box("left"), b = box("right");
        equal(a.height,1180,n); equal(b.height,1180,n); equal(b.left-a.right,40,n);
        verify(inside(a)&&inside(b),"pair cropping",n);
      }
      if (n>=38 && n<75) verify(on("before")&&!on("home"),"two offers",n);
      if (n>=132 && n<=258) equal(box("preview").top,sel("#seller .screen").getBoundingClientRect().top,n);
      for (const [at,id] of [[99,"focused"],[108,"one"],[111,"twelve"],[113,"discount"],
        [270,"period"],[285,"dates"],[306,"start"],[342,"through"],[381,"saved"]]) {
        if(n===at) verify(on(id),id,n);
      }
      for (const [start,id,x,y] of taps) {
        if (n!==start) continue;
        const r = ring.getBoundingClientRect(), view = sel("#"+id+" .screen").getBoundingClientRect();
        verify(inside(r) && ring.parentElement.closest(".phone").id===id, "tap",n);
        equal(r.width,120,n); equal(r.height,120,n);
        equal(r.left+60,view.left+x*scale,n); equal(r.top+60,view.top+y*scale,n);
        events.push([n/30,id,x,y]);
      }
      const dateHint = n>=390 && n<438, autoHint = n>=486 && n<534;
      verify(visible("pa")===(dateHint||autoHint),"hint",n);
      verify(visible("clock")===(n>=450&&n<486),"clock",n);
      if (visible("clock")) verify(inside(box("clock"))&&!visible("pa"),"date capsule",n);
      if (dateHint || autoHint) {
        const r=sel(dateHint?"#seller .screen":"#right .screen").getBoundingClientRect();
        const anchor=r.top+r.width*(dateHint?535/390:469/350);
        verify(inside(box("pa")) && Math.abs(box("pa").top-anchor)<40,"anchor",n);
        verify(sel("#pa span").innerText===(dateHint?"Сроки — ваши":"Включилась сама"),"text",n);
      }
      if (n>=456 && n<540) {
        verify(on("b2")===(n<480) && on("a2")===(n>=489) &&
          on("slide")===(n>=480&&n<489),"automatic price",n);
      }
      if(n>=566 && n<585) verify(on("after")&&!on("plus1")&&!on("plus2"),"empty bag",n);
      if(n>=585 && n<603) verify(on("plus1")&&!on("plus2"),"120",n);
      if(n>=603 && n<630) verify(on("plus2"),"610",n);
      verify(visible("title")===(n>=634&&n<663),"title",n);
      if(n===646) verify(inside(sel("#title .key").getBoundingClientRect()),"title overflow",n);
      verify(visible("end")===(n>=666),"end card",n);
      [...el("end").children].forEach((node,i)=>{
        equal(+node.style.opacity, +(n>=[666,672,690][i]), n);
        if(n>=690) verify(inside(node.getBoundingClientRect()),"end card overflow",n);
      });
    }
    return {frames:756,seconds:25.2,taps:events};
  });
  console.log(report);
}).catch(error => {console.error(error);process.exitCode=1});
