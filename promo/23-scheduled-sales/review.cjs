const studio = require("./studio.cjs");
studio(async page => {
  console.log(await page.evaluate(() => {
    function check(test, what) { if (!test) throw Error(what); }
    const rect = id => el(id).getBoundingClientRect();
    const inside = (r,m=0) => r.left>=m && r.top>=m && r.bottom<=1920-m && r.right<=1080-m;
    const seen = id => el(id).getBoundingClientRect().width>0;
    const expected = [[0,"home"],[96,"home"],[108,"before"],[174,"before"],
      [249,"editor"],[263,"focused"],[279,"one"],[282,"twelve"],[285,"discount"],
      [365,"period"],[405,"dates"],[436,"start"],[474,"through"],[562,"through"],
      [581,"during"],[707,"long"],[812,"long"],[830,"saved"],[876,"b2"],[923,"a2"],
      [1002,"after"],[1005,"plus1"],[1050,"plus2"]];
    const checks=new Map(expected);
    for(let n=0;n<1233;n++) {
      frame(n);
      if(checks.has(n)) check(seen(checks.get(n)),"Missing state "+n);
      if(+el("pa").style.opacity>0){
        const r=rect("pa"),tip=parseFloat(el("pa").style.getPropertyValue("--tip"));
        check(inside(r,28),"Caption "+n+" "+JSON.stringify(r));
        check(tip>40 && tip<el("pa").offsetWidth-40,"Pointer "+n);
        if(n>=726 && n<815) check(r.bottom+22<rect("long").top+1207*(rect("long").width/390),"Save summary obscured");
      }
      if(n>=260 && n<=292){
        check(sel("#pa span").textContent.includes("скидку на товар") && +el("pa").style.opacity===1,
          "Discount hint must stay during typing");
        const editor=sel("#seller .screen").getBoundingClientRect();
        check(rect("pa").top-22>editor.top+298*editor.width/390,"Price hidden");
      }
      if(n===120 || n===173){
        const d=(rect("fixedHeader").top-rect("beforeLong").top)*390/rect("fixedHeader").width;
        check(Math.abs(d-(n===120?0:405))<.1,"Discount list scroll");
      }
      if(+el("clock").style.opacity) check(inside(rect("clock"),40),"Date "+n);
      if(focusBox.isConnected) check(inside(rect("focus"),5),"Control "+n);
      if(n>=190 && n<=230) check(+el("title").style.opacity===1,"Seller transition "+n);
      for(const [at,id,x,y] of taps) if(n>=at && n<at+5) {
        const t=rect("ring");
        check(inside(t),"Tap bounds "+n);
        const screen=sel("#"+id+" .screen").getBoundingClientRect();
        check(Math.abs(t.width-(120-40*(n-at)/4.5))<.1,"Tap size "+n);
        check(Math.abs(t.left+t.width/2-screen.left-x*screen.width/390)<.1 &&
          Math.abs(t.top+t.height/2-screen.top-y*screen.width/390)<.1,"Tap target "+n);
      }
      if(n===579 || n===769) {
        const offset=(rect("during").top-rect("long").top)*390/rect("long").width;
        check(Math.abs(offset-(n===579?0:776))<.1,"Preview scroll");
      }
      if (n>=1167) check([...el("end").children].every(e=>+e.style.opacity===1 &&
        inside(e.getBoundingClientRect(),40)),"End card "+n);
    }
    return {frames:1233,taps:taps.map(t=>t[0]),captions:notes.length,
      states:expected.length,controls:highlights.length};
  }));
}).catch(e=>{console.error(e);process.exitCode=1});
