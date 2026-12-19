import {build} from "vite";
import {build as bundle} from "esbuild";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import {chromium} from "playwright";
import assert from "node:assert/strict";
const root=path.resolve("../..");
const built=await build({root,configFile:false,plugins:[tailwindcss()],build:{
  write:false,assetsInlineLimit:10000000,rolldownOptions:{input:path.join(root,"src/styles/main.css")}
}});
const css=[built].flat().flatMap(b=>b.output).filter(o=>o.fileName.endsWith(".css")).map(o=>o.source).join("\n");
assert(css.includes('r6-'));
const js=await bundle({entryPoints:['entry.jsx'],write:false,bundle:true,platform:'browser',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'local-fixture',setup(b){
   b.onLoad({filter:/order-chat$/,namespace:'promo'},()=>({
     contents:'export {SellerChatButton} from "./src/features/order-chat/ui/SellerChatButton"; export const ChatHeader=()=>null;',
     resolveDir:root,loader:'js'
   }));
   b.onResolve({filter:/.*/},a=>{
     if(!a.importer||a.importer.includes('node_modules'))return;
     if(a.path.endsWith('/order-chat'))return {path:'order-chat',namespace:'promo'};
     if(a.path==='@tanstack/react-router'||/\/(bootstrap|StoreLogo|api|orders-api|useBack|useViewport|QueryBoundary|tab-history|PackingCarousel|r6-return|CabinetLogin|showcase|customer-navigation|workday-ui|order-list-filters|http-error|contracts\/workday|sales\/dates)$/.test(a.path))return {path:path.resolve('support.cjs')};
   })
 }}]});
const browser=await chromium.launch();
try{
 for (const num of [0,1,2]){
   const page=await browser.newPage({viewport:{width:390,height:764},deviceScaleFactor:3,reducedMotion:'reduce',locale:'ru-RU',timezoneId:'Europe/Moscow'});
   page.on('pageerror',console.error);
   await page.route(/^https?:/,r=>r.abort());
   await page.setContent('<!doctype html><html lang="ru"><meta charset="utf-8"><style>'+css+'</style><body><div id="root" data-seller="true"></div></body></html>');
   await page.evaluate(n=>{window.count=n},num);
   await page.addScriptTag({content:js.outputFiles[0].text});
   await page.waitForSelector(num?'.order-row':'#root h3',{timeout:6000});
   await page.evaluate(async()=>await document.fonts.ready);
   const txt=(await page.locator('body').innerText()).replace(/\s+/g,' ');
   assert(txt.includes('Заказы'));
   assert.equal(txt.includes('1042'),num>=1);
   assert.equal(txt.includes('1043'),num===2);
   if(num)assert(txt.includes('450'));
   if(num===2)assert(txt.includes('640'));
   console.log(num,txt);
   await page.screenshot({path:'assets/orders'+num+'.png'});
   await page.close();
 }
}finally{await browser.close()}
