// One decoded image in each successive second of the finished 40-second video.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const frames = [
  18,55,78,105,145,176,199,222,260,278,
  325,344,377,395,438,464,487,526,562,585,
  615,659,678,716,740,765,792,831,865,897,
  915,958,986,1016,1043,1069,1106,1122,1155,1199
];
assert.deepEqual(frames.map(n=>Math.floor(n/30)),Array.from({length:40},(_,i)=>i));
async function board() {
  const browser=await chromium.launch({args: process.env.PROMO_SINGLE?['--single-process','--disable-gpu']:[]});
  try {
    const page = await browser.newPage({viewport:{width:1952,height:5870},deviceScaleFactor:1,offline:true});
    const stamp = n=>'00:'+(n/30).toFixed(2).padStart(5,'0');
    const html=`<!doctype html><html lang="ru"><meta charset="utf-8"><style>
      @font-face{font-family:Inter;src:url("../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2");font-weight:100 900}
      @font-face{font-family:Inter;src:url("../node_modules/@fontsource-variable/inter/files/inter-cyrillic-wght-normal.woff2");font-weight:100 900;unicode-range:U+0400-04FF,U+2116}
      *{box-sizing:border-box}body{background:#15151a;color:white;margin:0;padding:0 36px 32px;font:500 23px Inter,sans-serif;}
      header{display:flex;align-items:center;height:166px;gap:24px;letter-spacing:-1.6px;font-size:54px;font-weight:700}
      header b{color:#ff4769}header span{margin-left:auto;color:#c1c2cb;font-size:25px;letter-spacing:-.5px;font-weight:500}
      section{display:grid;grid-template-columns:repeat(5,360px);gap:22px 20px}
      article{height:690px}img{display:block;width:360px;height:640px;border-radius:11px}
      footer{font-variant-numeric:tabular-nums;display:flex;justify-content:space-between;padding:13px 3px;color:#d6d7dc}
      footer span{color:#8a8b98;font-size:20px}
      </style><header><b>Korzina</b>22 · Свой магазин<span>40 с &nbsp; / &nbsp; 1080 × 1920 &nbsp; / &nbsp; 30 кадров/с</span></header>
      <section>${frames.map((n,j)=>'<article><img src="b'+n+'.png"><footer>'+stamp(n)+'<span>'+String(j+1).padStart(2,'0')+'</span></footer></article>').join('')}</section></html>`;
    fs.writeFileSync('frames/board.html',html);
    await page.goto(pathToFileURL(path.resolve('frames/board.html')).href);
    await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()))});
    await page.screenshot({path:'out/Korzina-22-v2-Storyboard.png',fullPage:true,timeout:90000});
  } finally {await browser.close()}
}
module.exports=frames;
if(require.main===module){
  if(process.argv.includes('--filter')) console.log("select='"+frames.map(n=>'eq(n,'+n+')').join('+')+"',scale=360:640:flags=lanczos");
  else if(process.argv.includes('--names')) frames.forEach((n,i)=>fs.renameSync('frames/still'+i+'.png','frames/b'+n+'.png'));
  else board().catch(e=>{console.error(e);process.exitCode=1});
}
