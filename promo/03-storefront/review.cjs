// Inspect every frame of the local composition, without relying on a playback clock.
const {chromium}=require("playwright");
const path=require("node:path");
const fs=require("node:fs");
(async()=>{
 const browser=await chromium.launch({args:process.env.PROMO_SINGLE?["--single-process","--disable-gpu"]:[]});
 try {
   const page=await browser.newPage({viewport:{width:1080,height:1920}});
   await page.goto("file://"+path.resolve("film.html"));
   const music=fs.readFileSync('music.py','utf8');
   const notes=JSON.parse(music.match(/for action in (\[.*\]):/)[1]);
   console.log(await page.evaluate(async notes=>{
     await Promise.all([...document.images].map(i=>i.decode()));
     await document.fonts.ready;
     const assert=(test,why)=>{if(!test)throw Error(why)};
     const rect=id=>el(id).getBoundingClientRect();
     const taps=[];
     let wasTap=false, titleFrames=0;
     assert(document.querySelectorAll('.phone').length===1,'phone count');
     for(let i=0;i<936;i++){
       frame(i);
       const tick=el('ring').style.display==='block';
       if(tick&&!wasTap){
         taps.push((i-36)/30);
         const r=rect('ring'), c=rect('control');
         assert(Math.abs(r.width-120)<.1&&r.x>=c.x&&r.right<=c.right&&r.y+60>=c.y&&r.y+60<c.bottom,'tap '+i);
         assert(Math.abs(c.width-840)<.1&&c.height>=200&&c.height<=260,'card');
         const name=el('label').textContent;
         assert((el('options').style.display==='flex')===['Категории','Подборки'].includes(name),'switch');
         assert((el('colors').style.display==='flex')===(name==='Цвет витрины'),'color selection');
         assert(rect('label').right<=rect(name==='Цвет витрины'?'colors':'add').left,'title overlap');
       }
       wasTap=tick;
       if(+el('title').style.opacity>0){assert(i>=75&&i<111,'title');titleFrames++}
       if(i===0)assert(Math.abs(rect('mobile').height-1500)<.1&&Math.abs(rect('mobile').top-300)<.1,'phone size');
       if(i===633)assert(Math.abs(rect('mobile').height-2400)<.1,'zoom');
       if(i>=612&&i<=648)assert(rect('brand1').bottom<rect('control').top,'brand covered '+i);
       if([361,488].includes(i)){
          const r=rect(i===361?'cat4':'col3'),v=document.querySelector('.screen').getBoundingClientRect();
          assert(r.right<=v.right&&r.bottom<rect('control').top,'end of rail');
       }
       if(i===374||i===510)assert(rect(i===374?'catRow':'colRow').height===0,'hidden');
       if(i===398||i===532)assert(rect(i===398?'catRow':'colRow').height>300,'restored');
       if(i>=846)assert(el('scene').style.visibility==='hidden'&&el('end').style.opacity==='1','final');
       if(i>=870)assert([...el('end').children].every(c=>c.style.opacity==='1'),'CTA');
     }
     assert(titleFrames>0&&taps.length===21&&JSON.stringify(taps)===JSON.stringify(notes),'clicks '+taps);
     return {frames:936,taps,titleFrames};
   },notes));
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
