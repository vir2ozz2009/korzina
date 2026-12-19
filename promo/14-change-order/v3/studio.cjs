const { readFileSync } = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const scene = require("./scene.cjs");
const assets = ["order", "catalog", "added", "seller", "inbox", "logo"];
function makeScene() {
  const pictures = {};
  for (const name of assets) {
    const ext = name === "logo" ? "png" : "webp";
    const file = path.join(__dirname, "../assets", name+"."+ext);
    pictures[name] = "data:image/"+ext+";base64," + readFileSync(file).toString("base64");
  }
  return scene(pictures);
}
module.exports = async function studio(work) {
  const browser = await chromium.launch({
    args: process.env.PROMO_SINGLE ? ["--single-process", "--disable-gpu"] : [],
  });
  try {
    const page = await browser.newPage({ viewport: { width:1080, height:1920 }, deviceScaleFactor:1 });
    const errors = [];
    page.on("pageerror", e=>errors.push(e.message));
    page.on("requestfailed", r=>errors.push(r.failure()?.errorText || "asset"));
    const svg = makeScene();
    await page.setContent('<!doctype html><html lang="ru"><meta charset="utf-8">'+
      '<style>*{margin:0}html,body{overflow:hidden}svg{display:block}</style><body>'+svg+'</body></html>');
    for (const subset of ["latin","cyrillic","latin-ext"]) {
      const font = require.resolve("@fontsource-variable/inter/files/inter-"+subset+"-wght-normal.woff2");
      const data = readFileSync(font).toString("base64");
      const range = subset==="latin" ? "U+0000-00FF,U+2000-206F,U+20AC,U+2212" :
        subset==="cyrillic" ? "U+0400-04FF,U+2116" : "U+20BD";
      await page.addStyleTag({content:'@font-face{font-family:Inter;font-weight:100 900;unicode-range:'+range+';src:url(data:font/woff2;base64,'+data+')}'});
    }
    await page.evaluate(async()=>{
      const s=document.querySelector("svg");
      s.pauseAnimations();
      window.frame = n=>s.setCurrentTime((n+.0001)/30);
      frame(0);
      await Promise.all(Array.from(s.querySelectorAll("image"), e=>{
        const img = new Image(); img.src=e.href.baseVal; return img.decode();
      }));
      await document.fonts.ready;
    });
    if(errors.length) throw Error(errors.join(", "));
    const result=await work(page);
    if(errors.length) throw Error(errors.join(", "));
    return result;
  } finally {await browser.close()}
};
