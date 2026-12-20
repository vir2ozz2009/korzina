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
     frame(170);
     await Promise.all([...document.images].map(i=>i.decode()));
     await document.fonts.ready;
     const assert=(test,why)=>{if(!test)throw Error(why)};
     const rect=id=>el(id).getBoundingClientRect();
     const taps=[];
     let wasTap=false, titleFrames=0,swipeLeft=0,swipeRight=0;
     assert(document.querySelectorAll('.phone').length===1,'phone count');
     for(let i=0;i<1320;i++){
       frame(i);
       const tick=el('ring').style.display==='block';
       const inserted=el('settings').style.display==='flex';
       if (inserted) {
         assert(el('control').style.display==='none','duplicate controls '+i);
         const panel=el('settings');
         for(const article of panel.children)if(article.style.display==='flex'){
           const a=article.getBoundingClientRect();
           for(const item of article.children){
             const v=item.getBoundingClientRect();
             assert(v.left>=a.left-1&&v.right<=a.right+1 && item.scrollWidth<=item.clientWidth+2,'overflow '+i+' '+item.id);
           }
         }
       }
       if(tick&&!wasTap){
         taps.push(i/30);
         const r=rect('ring'),c=rect(inserted?'settings':'control');
         assert(Math.abs(r.width-120)<.1&&r.x>=c.x&&r.right<=c.right&&r.y+60>=c.y&&r.y+60<c.bottom,'tap '+i);
         assert(Math.abs(c.width-840)<.1&&c.height>=200&&c.height<=260,'card');
         if(!inserted){
           const name=el('label').textContent;
           assert((el('options').style.display==='flex')===['Категории','Подборки'].includes(name),'switch');
           assert((el('colors').style.display==='flex')===(name==='Цвет витрины'),'color selection');
           assert(rect('label').right<=rect(name==='Цвет витрины'?'colors':'add').left,'title overlap');
         }
       }
       wasTap=tick;
       if(+el('title').style.opacity>0){assert(i>=75&&i<111,'title');titleFrames++}
       if(i===0)assert(Math.abs(rect('mobile').height-1500)<.1&&Math.abs(rect('mobile').top-300)<.1,'phone size');
       if([161,245,493,590,1017].includes(i))assert(Math.abs(rect('mobile').height-2400)<.1,'zoom');
       if (i===161||i===191||i===275){
         assert(+el('wheat').style.opacity===(i===161?0:1),'logo '+i);
         assert(el('storeName').textContent===(i===275?'Лавка у Марины':'Лавка'),'name '+i);
       }
       if(i>=231&&i<=280)assert(el('storeName').textContent===el('entry').textContent,'typing '+i);
       if(i===449||i===493||i===590){
         assert(+el('star').style.opacity===(i===449?0:1),'favorite');
         assert(+el('packs').style.opacity===(i===590?1:0),'combo');
         const id=i===449?'sale':i===493?'star':'packs';
         const b=rect(id),rail=rect('shortcuts');
         assert(b.left>=rail.left&&b.right<=rail.right&&b.bottom<rect('settings').top&&b.y>rect('berry').bottom,'button visible '+i);
         if(i!==449)assert(el(id).classList.contains('glow'),'emphasis '+id);
       }
       if(i===509||i===570||i===655){
         const x=rect('orders').left;
         if(i===509)swipeLeft=x;
         if(i===570){swipeRight=x;assert(swipeLeft-swipeRight>300,'swipe left')}
         if(i===655)assert(x-swipeRight>300,'swipe right');
       }
       if(i>=996&&i<=1032)assert(rect('brand1').bottom<rect('control').top,'brand covered '+i);
       if([745,872].includes(i)){
          const r=rect(i===745?'cat4':'col3'),v=document.querySelector('.screen').getBoundingClientRect();
          assert(r.right<=v.right&&r.bottom<rect('control').top,'end of rail');
       }
       if(i===758||i===894)assert(rect(i===758?'catRow':'colRow').height===0,'hidden');
       if(i===782||i===916)assert(rect(i===782?'catRow':'colRow').height>300,'restored');
       if(i>=1230)assert(el('scene').style.visibility==='hidden'&&el('end').style.opacity==='1','final');
       if(i>=1254)assert([...el('end').children].every(c=>c.style.opacity==='1'),'CTA');
     }
     assert(titleFrames>0&&taps.length===25&&JSON.stringify(taps)===JSON.stringify(notes),'clicks '+taps);
     return {frames:1320,taps,titleFrames};
   },notes));
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
