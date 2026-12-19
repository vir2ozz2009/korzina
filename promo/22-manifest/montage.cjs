'use strict';
// 30 fps. Each time is relative to the action of the original edit, without its own titles.
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

function cut(i) {
  if (!(Number.isInteger(i) && i >= 0 && i < 1200)) throw Error("Frame out of range");
  if (i < 240) return ["04", Math.max(i - 36, 0), i < 36 ? i : -1];
  if (i < 660) {
    // The source has 330 frames but this slot has 384. Hold the detail at maximum magnification.
    let n = 141 + Math.max(0, i - 276);
    if (n >= 447) n = Math.max(447, n - 54);
    return ["01", n, i < 276 ? i - 240 : -1];
  }
  if (i < 774) return ["09", Math.min(95,36+Math.max(0,i-696)), i<696 ? i-660 : -1];
  if (i < 852) return ["10", 354+i-774, -1];
  if (i < 930) return ["15", 66+Math.min(58,i-852), -1];
  if (i < 1005) return ["16", 87+i-930, -1];
  if (i < 1080) return ["13", 330+Math.min(71,i-1005), -1];
  return ["01", 516 + i - 1080, -1];
}
function setUp(id) {
  const css = document.createElement("style");
  css.textContent = `
  #pa,#tk,#title,#terms:not(img),#control,#guide{display:none!important}
  #manifest{position:absolute;top:50%;left:0;width:100%;text-align:center;
    font:700 112px/1.17 Inter,sans-serif;letter-spacing:-3.6px;color:white;
    text-shadow:0 5px 10px rgba(28,2,10,.4);z-index:20;opacity:0;white-space:nowrap}
  #manifest b{display:block;color:#ffe27a;font-weight:700}
  #manifest span{display:inline-block}
  #offer{position:absolute;top:289px;left:50%;transform:translateX(-50%);display:flex;align-items:center;
    background:#1C1C1E;color:#fff;text-align:left;padding:34px 40px;gap:30px;z-index:18;
    box-shadow:0 13px 36px #29081240;border-radius:42px;width:898px;white-space:nowrap;opacity:0}
  #offer strong,#offer span{display:block;font:730 62px/1.07 Inter,sans-serif;letter-spacing:-2.3px}
  #offer span{font-size:44px;line-height:1.15;margin-top:10px;letter-spacing:-1.3px;font-weight:570;color:#ffe27a}
  #offer i{width:112px;height:112px;flex-shrink:0;display:grid;place-items:center;border-radius:60px;background:#FF335F}
  #offer svg{height:68px;width:68px}
  #end span{font:600 48px/1.24 Inter,sans-serif;letter-spacing:-1.3px}
  `;
  document.head.appendChild(css);
  const text = {
    "04": "<span>У вас есть</span><b>товар</b>",
    "01": "<span>Теперь —</span><b>свой магазин</b>",
    "09": "<span>Как получать</span><b>больше заказов?</b>"
  };
  if (text[id]) document.body.insertAdjacentHTML("beforeend", '<div id="manifest">' + text[id] + '</div>');
  if(id==="01") document.querySelector('#end span').innerHTML='Акции помогают продавать больше<br>и получать повторные заказы';
  const data = {
    "09": ["Промокод", "−10% на первый заказ", "M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4z M9 15l6-6 M9 9h.01 M15 15h.01"],
    "10": ["Акция «2 + 1»", "Третий йогурт в подарок", "M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C11 2 8 2 6.5 3.6S5 8 12 8C13 2 16 2 17.5 3.6S19 8 12 8"],
    "15": ["Кэшбэк", "3% вернутся на счёт", "M3 10a9 9 0 1 1 1 7M3 4v6h6M11 17V7h3a3 3 0 0 1 0 6H9M9 15h5"],
    "16": ["Любимый товар", "−20% на гранолу", "M12 2.5l3 6 6.7 1-4.86 4.7 1.15 6.65L12 17.7l-5.99 3.15 1.15-6.65L2.3 9.5l6.7-1z"],
    "13": ["Регулярный заказ", "Напоминание раз в неделю", "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM7 3v4M17 3v4M3 10h18M8.5 15.5l2.3 2.3 4.7-4.7"]
  };
  if (data[id]) {
    const [title,detail,icon]=data[id];
    document.body.insertAdjacentHTML("beforeend",
      '<aside id="offer"><i><svg viewBox="0 0 24 24" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="'+icon+'"/></svg></i>'+
      '<div><strong>'+title+'</strong><span>'+detail+'</span></div></aside>');
  }
}
function draw([i, id, n, tk]) {
  const get = name => document.getElementById(name);
  const linear = v => Math.max(0, Math.min(1, v));
  frame(n);
  if (get("offer")) {
    const [start,stop]=({"09":[696,774],"10":[774,852],"15":[852,930],"16":[930,1005],"13":[1005,1080]})[id];
    const left=i-start;
    const alpha=Math.min(linear(left/6),linear((stop-i)/5));
    const opening=linear(left/6);
    Object.assign(get("offer").style,{opacity:alpha,transform:"translateX(-50%) scale("+(.94+.06*opening)+")"});
    // Keep the five captions in one place. Only zoom the content under them.
    const move=(name,y,z)=>get(name).style.transform='translateY('+y+'px) scale('+z+')';
    if(id==="09" && tk<0){
      const t=ease(left,8,23);
      move('intro',-73*t,1500/870+.55*t);
    }
    if(id==="10"){
      const t=ease(left,35,51);
      move('buyer',155+55*t,2.38+.07*t);
      touch(n);
    }
    if(id==="15") {
      const t=ease(left,25,42);
      move('device',310+210*t,1.97+.44*t);
    }
    if(id==="16"){
      const t=ease(left,5,20);
      move('device',-352*t,1500/870+.64*t);
    }
    if(id==="13"){
      const t=ease(left,23,38);
      move('device',-80-150*t,2.11+.35*t);
      const ring=get('ring');
      if(ring) ring.style.transform='translate(-50%,-50%) scale('+(1500/870/(2.11+.35*t))+')';
    }
  }
  if (id === "04" && n >= 60 && n < 72) {
    // P5 instead of the P3 movement between the two source segments.
    get("opening").style.visibility='hidden';
    get("editor").style.visibility='visible';
    get("editor").style.transform='scale('+(1500/870)+')';
    editorAt(n/30);
  }
  const mid = 50 + 3.6 * Math.sin(Math.PI * Math.min(i,1080)/180);
  get("ground").style.background='linear-gradient(180deg,#ff004d 0%,#ff3d34 '+mid+'%,#ff7a1a 100%)';
  if (get('manifest')) {
    const b = tk < 0 ? 0 : 1-linear((tk-28.5)/7.5);
    const up = linear((tk-27)/6);
    get('scene').style.filter = b>0 ? 'blur('+31*b+'px) brightness('+(1-.45*b)+')':'none';
    Object.assign(get('manifest').style,{
      opacity:Math.min(linear((tk-3.6)/9),1-up),
      transform:'translateY(calc(-50% - '+(60*up)+'px))'
    });
  }
  if (i >= 1080) {
    get('scene').style.display = 'none';
    get('end').style.opacity='1';
  }
}
async function load(page,id) {
  const base = path.resolve('src',id);
  await page.goto(pathToFileURL(path.join(base, 'film.html')).href);
  if (id === "04") {
    const read = f => fs.readFileSync(path.join(base,'assets',f),'utf8');
    const css = read('ui.css')+'\n*{transition:none!important;animation:none!important;scrollbar-width:none!important}html,body{height:740px!important;overflow:hidden;background:#f3f3f3}main{will-change:auto}';
    const fragments=Object.fromEntries(['catalog','table','form'].map(k=>[k,'<style>'+css+'</style><body>'+read(k+'.html')+'</body>']));
    await page.evaluate(data=>mount(data),fragments);
  }
  await page.evaluate(setUp,id);
  await page.evaluate(async () => {
    await Promise.all(Array.from(document.images,x=>x.decode()));
    await document.fonts.ready;
    const nodes = document.querySelectorAll('#manifest>*');
    for(const el of nodes) {
      const r = new Range();
      r.selectNodeContents(el);
      const bounds = r.getBoundingClientRect();
      if(bounds.left<50 || bounds.right>1030) throw Error('Title does not fit: '+el.textContent);
    }
  });
}
async function play(indices, visit) {
  const browser=await chromium.launch({args:process.env.PROMO_SINGLE?['--single-process','--disable-gpu']:[]});
  try {
    const page=await browser.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:1,offline:true});
    const errors=[];
    page.on('pageerror',err=>errors.push(String(err)));
    page.on('requestfailed',r=>errors.push(r.url()));
    let prev='';
    for (const i of indices) {
      const data = cut(i);
      if (prev!==data[0]) {
        await load(page,data[0]);
        prev=data[0];
      }
      await page.evaluate(draw,[i,...data]);
      if (errors.length) throw Error(errors.join('\n'));
      await visit(page,i,data);
    }
  } finally {
    await browser.close();
  }
}
module.exports={play,cut};
