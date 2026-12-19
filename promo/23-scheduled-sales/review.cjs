const studio = require("./studio.cjs");
studio(async page => {
  console.log(await page.evaluate(() => {
    function check(test, what) { if (!test) throw Error(what); }
    const rect = id => el(id).getBoundingClientRect();
    const inside = (r,m=0) => r.left>=m && r.top>=m && r.bottom<=1920-m && r.right<=1080-m;
    const seen = id => el(id).getBoundingClientRect().width>0;
    const expected = [[0,"home"],[96,"home"],[111,"before"],[197,"before"],
      [294,"editor"],[308,"focused"],[324,"one"],[327,"twelve"],[330,"discount"],
      [410,"period"],[450,"dates"],[481,"start"],[519,"through"],[607,"through"],
      [626,"during"],[752,"long"],[857,"long"],[875,"saved"],[921,"b2"],[968,"a2"],
      [1047,"after"],[1050,"plus1"],[1095,"plus2"]];
    const checks=new Map(expected);
    for(let n=0;n<1278;n++) {
      frame(n);
      if(checks.has(n)) check(seen(checks.get(n)),"Missing state "+n);
      if(+el("pa").style.opacity>0){
        const r=rect("pa"),tip=parseFloat(el("pa").style.getPropertyValue("--tip"));
        check(inside(r,28),"Caption "+n+" "+JSON.stringify(r));
        check(tip>40 && tip<el("pa").offsetWidth-40,"Pointer "+n);
        if(n>=771 && n<860) check(r.bottom+22<rect("long").top+1207*(rect("long").width/390),"Save summary obscured");
      }
      if(+el("clock").style.opacity) check(inside(rect("clock"),40),"Date "+n);
      if(focusBox.isConnected) check(inside(rect("focus"),5),"Control "+n);
      if(n>=218 && n<=272) check(+el("title").style.opacity===1,"Seller transition "+n);
      for(const [at,id,x,y] of taps) if(n>=at && n<at+5) {
        const t=rect("ring");
        check(inside(t),"Tap bounds "+n);
        const screen=sel("#"+id+" .screen").getBoundingClientRect();
        check(Math.abs(t.width-(120-40*(n-at)/4.5))<.1,"Tap size "+n);
        check(Math.abs(t.left+t.width/2-screen.left-x*screen.width/390)<.1 &&
          Math.abs(t.top+t.height/2-screen.top-y*screen.width/390)<.1,"Tap target "+n);
      }
      if(n===624 || n===814) {
        const offset=(rect("during").top-rect("long").top)*390/rect("long").width;
        check(Math.abs(offset-(n===624?0:776))<.1,"Preview scroll");
      }
      if (n>=1212) check([...el("end").children].every(e=>+e.style.opacity===1 &&
        inside(e.getBoundingClientRect(),40)),"End card "+n);
    }
    return {frames:1278,taps:taps.map(t=>t[0]),captions:notes.length,
      states:expected.length,controls:highlights.length};
  }));
}).catch(e=>{console.error(e);process.exitCode=1});
