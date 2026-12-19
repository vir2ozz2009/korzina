const studio=require('./studio.cjs');
studio(async page=>{
  console.log(await page.evaluate(()=>{
    const ok=(v,label,n)=>{if(!v)throw new Error(n+' '+label)};
    const rect=id=>el(id).getBoundingClientRect();
    const visible=id=>getComputedStyle(el(id)).display!=='none';
    const step=(a,b,n)=>ok(Math.abs(a-b)<.3,a+' != '+b,n);
    const cues=[[79,177],[213,284],[299,356],[466,582],[588,669],[958,1066],[1163,1252]];
    const targets=[[195,650,'hotAdd'],[338,327,'hotSwitch'],[195,732,'hotSave'],
      [133,732,'hotCake'],[195,642,'hotAttach'],[195,714,'hotSend'],
      [80,178,'hotRef'],[348,364],[195,650,'hotPrice'],[195,714,'hotQuote'],
      [167,480,'hotBuy'],[167,480],[195,726]];
    const tapsChecked=[];
    ok(last===1452 && document.querySelectorAll('.phone').length===1,'one device',0);
    let n=0;
    for(;n<last+90;n++){
      frame(n);
      ok(!el('checkout'),'unexpected checkout screen',n);
      ok(visible('scene')===(n<last),'scene end',n);
      ok((+el('title').style.opacity>0)===(n>=4&&n<65),'title duration',n);
      if(n===25)ok(sel('#title div').offsetWidth<1025,'title width',n);
      if(n>=74&&n<last){
        const glass=sel('.screen').getBoundingClientRect(),left=rect('shop'),right=rect('work');
        const side=(rect('active').left-rect('roles').left-8)/406;
        step(left.right,right.left,n);
        step(left.top,right.top,n);
        step(glass.left-left.left,side*glass.width,n);
        step(rect('lit').left,rect('roles').left+8,n);
        ok(+el('roles').style.opacity===1&&rect('phone').bottom<rect('roles').top,'role covered',n);
        if(changes.some(([a,b])=>a<n&&n<b)){
          step(rect('phone').top,161,n);
          ok(!ring.isConnected,'tap during change',n);
        }else{
          const seller=(n>=211&&n<=377)||(n>=764&&n<=1105);
          step(side,+seller,n);
          ok(getComputedStyle(el(seller?'work':'shop')).visibility==='visible','wrong role',n);
        }
      }
      const caption=cues.some(([from,to])=>n>from&&n<to);
      ok((+el('pa').style.opacity>0)===caption,'caption time',n);
      if(caption){
        const p=rect('pa');
        ok(p.left>24&&p.right<1056&&p.top>24&&p.bottom<rect('roles').top,'caption exceeds frame',n);
        const tip=parseFloat(el('pa').style.getPropertyValue('--tip'));
        ok(tip>36&&tip<el('pa').offsetWidth-36,'caption pointer',n);
      }
      const tap=taps.findIndex(([t])=>t===n);
      if(tap>=0){
        const r=ring.getBoundingClientRect(),scr=sel('.glass').getBoundingClientRect();
        const [x,y,target]=targets[tap];
        step(r.width,120,n);
        step(r.left+60,scr.left+scr.width*x/390,n);
        step(r.top+60,scr.top+scr.width*(y+54)/390,n);
        if(target){
          const box=rect(target);
          step(r.left+60,box.left+box.width/2,n);
          step(r.top+60,box.top+box.height/2,n);
          ok(+el(target).style.opacity>0,'highlight',n);
        }
        ok(r.top>0&&r.bottom<rect('roles').top&&r.left>0&&r.right<1080,'tap clipped',n);
        tapsChecked.push(n);
      }
      if(n===60)step(rect(first).height,1500,n);
      if(n===129)step(rect(first).height,2205,n);
      if(n===25)ok(sel('#title div').innerText.replace(/\s+/g,' ')==='Товары на заказ — это просто','opening text',n);
      if(n===125)ok(+el('hotExample').style.opacity>.5&&sel('#pa span').textContent.includes('карточка'),'cake description',n);
      if(n===253)ok(+el('hotAdd').style.opacity>.5&&sel('#pa span').textContent.includes('Продавец'),'add product',n);
      if(n>=299&&n<=366)ok(visible('editor')&&visible('enabled')===(n>=347),'made-to-order switch',n);
      if(n>=467&&n<669)ok(rect('pa').bottom<rect('requestSheet').top,'request obscured',n);
      if(n===541)ok(sel('#pa span').textContent==='Покупатель пишет свои пожелания'&&visible('write')&&el('write').textContent.includes('С вишней'),'buyer identity',n);
      if(n===583)ok(el('write').textContent===question,'request text',n);
      if(n>=600&&n<674)ok(visible('attached')===(n>=611),'reference attached',n);
      if(n===850)ok(visible('sampleSheet')&&rect('sampleSheet').top>0,'photo preview',n);
      if(n===1020)ok(visible('quote2400')&&visible('quoteSheet')&&rect('pa').bottom<rect('quoteSheet').top,'amount',n);
      if(n===1200)ok(+el('hotBuy').style.opacity>.5&&rect('pa').top>rect('hotBuy').bottom,'chat call to action',n);
      if(n>=1154&&n<1300)ok(+el('newCard').style.opacity===1&&visible('buyerCart')===(n>=1254),'chat button',n);
      if(n>=1311&&n<last)ok(visible('cart')&&visible('done')===(n>=1375),'cake order',n);
      if(n>=last+24){
        ok(sel('#end span').textContent==='На заказ — это просто','closing text',n);
        ok([...el('end').children].every(node=>node.style.opacity==='1'&&node.getBoundingClientRect().width<1040),'closing slate',n);
      }
    }
    ok(tapsChecked.length===targets.length,'missing tap',n);
    return {frames:n,tapsChecked,captions:cues.length,switches:changes.length,end:last/30};
  }));
}).catch(e=>{console.error(e);process.exitCode=1});
