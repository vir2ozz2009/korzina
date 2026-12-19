const studio = require("./studio.cjs");
studio(async page => {
  console.log(await page.evaluate(async () => {
    const assert = (ok,why) => {if(!ok) throw Error(why)};
    const rect = x=>x.getBoundingClientRect();
    const inside = r=> r.x>=-1&&r.y>=-1&&r.right<=1081&&r.bottom<=1921;
    const alpha = id=>+getComputedStyle(el(id)).opacity;
    const checks = new Map();
    const count = {};
    const readable={first:0,last:0};
    const spans = {};
    await document.fonts.ready;
    assert(document.fonts.check('700 50px Inter','Данные'),'Inter');
    assert(el('days').children.length===30 && el('months').children.length===12,'Retention counts');
    for(let n=0;n<990;n++){
      const t=(n-150)/30;
      frame(n);
      const r=rect(el('phone'));
      const matrix=new DOMMatrix(getComputedStyle(el('phone')).transform);
      assert(matrix.a>0 && matrix.b===0 && matrix.c===0 && matrix.d>0,'phone rotation');
      const ok=(v,why)=>assert(v,n+' '+why);
      if(n<660)ok(Math.abs(r.height-1100)<.1 && inside(r),'device');
      if(n>=675&&n<=729)ok(Math.abs(r.height-1760)<.1 && inside(r),'zoom');
      if(t<3||t>=12)ok(alpha('night')===0 && alpha('clock')===0,'day');
      if(t>=3.6&&t<=11.4)ok(alpha('night')>.999,'night');
      if(t>=12.6&&t<=14.2)ok(getComputedStyle(el('cloud')).filter.includes('grayscale(1)'),'grey');
      if(t>=14.4)ok(getComputedStyle(sel('.glass')).filter==='none','colour');
      if(alpha('pa')>0){
        let txt=el('pa').innerText;
        const box=rect(el('pa'));
        ok(inside(box) && box.height<125,txt+' box '+JSON.stringify(box));
        const time=spans[txt]??(spans[txt]=[n,n]); time[1]=n;
        if(alpha('pa')>=.999) count[txt]=(count[txt]||0)+1;
      }
      if(alpha('packet')>0) ok(inside(rect(el('packet'))),'packet');
      if(n===460)ok([...document.querySelectorAll('#ribbon i')].every(e=>+e.style.opacity>.999),'retention');
      if(n===160||n===680)ok(alpha(n===160?'banner1042':'banner1043')>0,'notification missing');
      for(let id of ['banner1042','banner1043']){
        const node=el(id);
        if(alpha(id)>.98)ok(rect(node.querySelector('b')).right<=rect(node).right-5,'banner overlap');
      }
      if(alpha('message')>.01){
        const panel=el(n<360?'first':'last');
        for(const item of panel.children){
          const box=rect(item);
          ok(inside(box)&&box.left>45&&box.right<1035,'titles '+box.left+' '+box.right);
        }
        if(alpha('message')>.99&&+panel.querySelector('p').style.opacity===1)readable[panel.id]++;
      }
      if(n>=900)ok(inside(rect(sel('.cta'))) && inside(rect(sel('.logo'))),'card');
      if(n===0||n===675||n===729) checks.set(n,Math.round(r.height));
    }
    assert(Object.keys(count).length===3,'Expected three captions');
    // A 1.2 second hold after fades.
    assert(Object.values(count).every(n=>n>=36),'Caption hold time');
    assert(readable.first>=118&&readable.last>=118,"short title");
    return {readable,frames:990,deviceHeights:[...checks],spans,count};
  }));
}).catch(e=>{console.error(e);process.exitCode=1});
