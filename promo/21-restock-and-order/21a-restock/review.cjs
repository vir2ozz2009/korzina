const studio=require('./studio.cjs');
studio(async page=>{
  console.log(await page.evaluate(()=>{
    const ok=(v,label,n)=>{if(!v)throw new Error(n+' '+label)};
    const rect=id=>el(id).getBoundingClientRect();
    const visible=id=>getComputedStyle(el(id)).display!=='none';
    const step=(a,b,n)=>ok(Math.abs(a-b)<.3,a+' != '+b,n);
    const isBerry=first==='fruit';
    const cues=isBerry?[[108,173],[310,426],[495,556]]:[[232,295],[601,674],[822,885]];
    const targets=isBerry?[[85,734],[181,671],[133,732],[322,732],[195,726]]:
      [[195,650],[338,327],[195,732],[133,732],[195,714],[195,650],[195,714],[167,368],[167,368],[195,726]];
    const tapsChecked=[];
    let n=0;
    for(;n<last+90;n++){
      frame(n);
      ok(!el('checkout'),'unexpected checkout screen',n);
      ok(visible('scene')===(n<last),'scene end',n);
      ok((+el('title').style.opacity>0)===(n>=4&&n<65),'title duration',n);
      if(n===25)ok(sel('#title div').offsetWidth<1025,'title width',n);
      const caption=cues.some(([from,to])=>n>from&&n<to);
      ok((+el('pa').style.opacity>0)===caption,'caption time',n);
      if(caption){
        const p=rect('pa');
        ok(p.left>24&&p.right<1056&&p.top>24&&p.bottom<1896,'caption exceeds frame',n);
        const tip=parseFloat(el('pa').style.getPropertyValue('--tip'));
        ok(tip>36&&tip<el('pa').offsetWidth-36,'caption pointer',n);
      }
      const tap=taps.findIndex(([t])=>t===n);
      if(tap>=0){
        const r=ring.getBoundingClientRect(), scr=sel('#'+taps[tap][1]+' .glass').getBoundingClientRect();
        const [x,y]=targets[tap];
        step(r.width,120,n);
        step(r.left+60,scr.left+scr.width*x/390,n);
        step(r.top+60,scr.top+scr.width*(y+54)/390,n);
        ok(r.top>0&&r.bottom<1920&&r.left>0&&r.right<1080,'tap clipped',n);
        if(n===570&&isBerry){
          const a=rect('openItem');
          step(r.top+60,a.top+a.height/2,n);
        }
        tapsChecked.push(n);
      }
      if(n===72)step(rect(first).height,1500,n);
      if(n===129)step(rect(first).height,2400,n);
      if(isBerry){
        if(n>=177&&n<180)ok(visible('waiting'),'waiting',n);
        if(n>=180&&n<252)ok(visible('confirmed'),'Telegram confirmation',n);
        if(n===360)ok(+el('hotCount').style.opacity>.5&&rect('hotCount').top>640,'seller demand',n);
        if(n===504)ok(+el('arrival').style.opacity===1&&el('arrival').innerText.includes('Привезли: Клубника'),'bot message',n);
        if(n>=586&&n<last)ok(visible('store')&&visible('added')===(n>=618),'bought after restock',n);
        if(n>=665&&n<last)ok(visible('cart')&&visible('done')===(n>=754),'strawberry order',n);
        if(n===810)ok(rect('done').top+225*rect('done').width/390<1000,'receipt position',n);
      } else {
        if(n===25)ok(sel('#title div').textContent==='Товары на заказ —это просто','opening text',n);
        if(n===125)ok(+el('hotExample').style.opacity>.5,'cake description',n);
        if(n===210)ok(visible('creator')&&+el('hotAdd').style.opacity>.5,'add product',n);
        if(n>=233&&n<=306)ok(visible('editor')&&visible('enabled')===(n>=277),'made-to-order switch',n);
        if(n===304)ok(+el('hotSave').style.opacity>.3,'save new product',n);
        if(n===520)ok(el('write').textContent===question,'request text',n);
        if(n===731)ok(visible('quote2400')&&visible('quoteSheet'),'amount',n);
        if(n>=814&&n<931)ok(+el('newCard').style.opacity===1&&visible('buyerCart')===(n>=888),'chat button',n);
        if(n>=822&&n<927)step(rect('buyer').height,2400,n);
        if(n>=943&&n<last)ok(visible('cart')&&visible('done')===(n>=1017),'cake order',n);
      }
      if(n>=last+24)ok([...el('end').children].every(node=>node.style.opacity==='1'&&node.getBoundingClientRect().width<1040),'closing slate',n);
    }
    ok(tapsChecked.length===targets.length,'missing tap',n);
    return {frames:n,tapsChecked,captions:cues.length,end:last/30};
  }));
}).catch(e=>{console.error(e);process.exitCode=1});
