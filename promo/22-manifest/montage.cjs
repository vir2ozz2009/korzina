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
  if (i < 744) return ["09", 36 + Math.max(0, i - 696), i < 696 ? i - 660 : -1];
  if (i < 792) return ["10", 234 + i - 744, -1];
  if (i < 840) return ["15", 66 + i - 792, -1];
  if (i < 888) return ["16", 36 + i - 840, -1];
  if (i < 936) return ["13", 126 + i - 888, -1];
  if (i < 1080) return ["03", 0, -1];
  return ["01", 516 + i - 1080, -1];
}
function setUp(id) {
  const css = document.createElement("style");
  css.textContent = `
  #pa,#tk,#title,#terms:not(img),#control{display:none!important}
  #manifest{position:absolute;top:50%;left:0;width:100%;text-align:center;
    font:700 112px/1.17 Inter,sans-serif;letter-spacing:-3.6px;color:white;
    text-shadow:0 5px 10px rgba(28,2,10,.4);z-index:20;opacity:0;white-space:nowrap}
  #manifest b{display:block;color:#ffe27a;font-weight:700}
  #manifest span{display:inline-block}
  #mosaic{position:absolute;inset:0;transform-origin:50% 50%}
  `;
  document.head.appendChild(css);
  const text = {
    "04": "<span>У вас есть</span><b>товар</b>",
    "01": "<span>Теперь —</span><b>свой магазин</b>",
    "09": "<span>И повод</span><b>вернуться</b>"
  };
  if (text[id]) {
    document.body.insertAdjacentHTML("beforeend", '<div id="manifest">' + text[id] + '</div>');
  }
  if (id !== "03") return;
  frame(0);
  const scene = document.getElementById('scene');
  const master = document.getElementById('mobile');
  const group = document.createElement('section');
  group.id = 'mosaic';
  scene.replaceChildren(group);
  for (let i=0; i<9; i++) {
    const copy = master.cloneNode(true);
    copy.id = 'display' + i;
    const color = swatches[i%5];
    const rgb = [1,3,5].map(j=>parseInt(color.slice(j,j+2),16));
    const matrix = [234,70,99].flatMap((v,k)=>{
      const delta = (rgb[k]-v)/164;
      return [+(k===0)+delta, +(k===1)-delta, +(k===2),0,0];
    }).concat([0,0,0,1,0]);
    const effect = document.getElementById('tint').cloneNode(true);
    effect.id = 'tone' + i;
    effect.firstElementChild.removeAttribute('id');
    effect.firstElementChild.setAttribute('values',matrix.join(' '));
    document.querySelector('defs').append(effect);
    for (const key of ['cart','shortcuts']) copy.querySelector('#'+key).style.filter='url(#tone'+i+')';
    if (i % 2) {
      copy.querySelector('#berry').style.transform = 'translate(-252px,56px)';
      copy.querySelector('#bake').style.transform = 'translate(67px,56px)';
    }
    Object.assign(copy.style,{
      left: 332 + (i % 3 - 1) * 314 + 'px',
      top: 525 + (Math.floor(i/3)-1) * 609 + 'px',
      transform:'scale('+(574/870)+')',
      visibility:'hidden'
    });
    group.append(copy);
  }
}
function draw([i, id, n, tk]) {
  const get = name => document.getElementById(name);
  const linear = v => Math.max(0, Math.min(1, v));
  if (id === "03") {
    const g = get("mosaic");
    for (const [j,node] of Array.from(g.children).entries()) {
      node.style.visibility = i-936 >= Math.round(5.4 * j) ? 'visible':'hidden';
    }
    const p = linear((i-984)/95);
    g.style.transform = 'scale('+(1-.1*p)+')';
  } else {
    frame(n);
    if (id === "04" && n >= 60 && n < 72) {
      // P5 instead of the P3 movement between the two source segments.
      get("opening").style.visibility='hidden';
      get("editor").style.visibility='visible';
      get("editor").style.transform='scale('+(1500/870)+')';
      editorAt(n/30);
    }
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
