const studio=require('./studio.cjs');
studio(async page=>{
  console.log(await page.evaluate(()=>{
    const ok=(v,label,n)=>{if(!v)throw new Error(n+' '+label)};
    const rect=id=>el(id).getBoundingClientRect();
    const visible=id=>getComputedStyle(el(id)).display!=='none';
    const step=(a,b,n)=>ok(Math.abs(a-b)<.3,a+' != '+b,n);
    const cues=[[79,201],[237,308],[323,380],[430,496],[514,648],[654,735],[1024,1132],[1229,1318]];
    const targets=[[195,650,'hotAdd'],[338,327,'hotSwitch'],[195,732,'hotSave'],
      [133,732,'hotCake'],[195,642,'hotAttach'],[195,714,'hotSend'],
      [80,198,'hotRef'],[348,364],[195,650,'hotPrice'],[195,714,'hotQuote'],
      [167,520,'hotBuy'],[167,520],[195,726]];
    const tapsChecked=[];
    ok(last===1518 && document.querySelectorAll('.phone').length===1,'one device',0);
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
          const seller=(n>=235&&n<=401)||(n>=830&&n<=1171);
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
      if(n===125)ok(+el('hotExample').style.opacity>.5&&sel('#pa span').textContent.includes('цены за 1 кг'),'flavours and price list',n);
      if(n===277)ok(+el('hotAdd').style.opacity>.5&&sel('#pa span').textContent.includes('Продавец'),'add product',n);
      if(n>=323&&n<=390)ok(visible('editor')&&visible('enabled')===(n>=371),'made-to-order switch',n);
      if(n===468)ok(+el('hotChoice').style.opacity>.5&&sel('#pa span').textContent.includes('с вишней за 1 200 ₽/кг'),'choice and price',n);
      if(n>=515&&n<735&&caption)ok(rect('pa').bottom<rect('requestSheet').top,'request obscured',n);
      if(n>=570&&n<585)ok(sel('#pa span').textContent.includes('вид торта и вес')&&visible('write')&&el('write').textContent==='Шоколадный с вишней, 2 кг.','type and weight',n);
      if(n===649)ok(el('write').textContent===question&&el('write').scrollHeight<=el('write').clientHeight,'request text',n);
      if(n>=666&&n<740)ok(visible('attached')===(n>=677),'reference attached',n);
      if(n===916)ok(visible('sampleSheet')&&rect('sampleSheet').top>0,'photo preview',n);
      if(n===1086)ok(visible('quote2400')&&visible('quoteSheet')&&rect('pa').bottom<rect('quoteSheet').top&&sel('#pa span').textContent.includes('2 кг × 1 200 ₽ = 2 400 ₽'),'amount',n);
      if(n===1266)ok(+el('hotBuy').style.opacity>.5&&rect('pa').top>rect('hotBuy').bottom,'chat call to action',n);
      if(n>=1220&&n<1366)ok(+el('newCard').style.opacity===1&&visible('buyerCart')===(n>=1320),'chat button',n);
      if(n>=1377&&n<last)ok(visible('cart')&&visible('done')===(n>=1441),'cake order',n);
      if(n>=last+24){
        ok(sel('#end span').textContent==='На заказ — это просто','closing text',n);
        ok([...el('end').children].every(node=>node.style.opacity==='1'&&node.getBoundingClientRect().width<1040),'closing slate',n);
      }
    }
    ok(tapsChecked.length===targets.length,'missing tap',n);
    return {frames:n,tapsChecked,captions:cues.length,switches:changes.length,end:last/30};
  }));
}).catch(e=>{console.error(e);process.exitCode=1});
