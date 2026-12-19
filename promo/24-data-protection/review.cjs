const studio=require('./studio.cjs');
studio(async page=>{
 console.log(await page.evaluate(async()=>{
  await document.fonts.ready;
  const a=id=>+getComputedStyle(el(id)).opacity;
  const rect=id=>el(id).getBoundingClientRect();
  const inside=r=>r.x>=-1&&r.y>=-1&&r.right<=1081&&r.bottom<=1921;
  const count={};
  for(let n=0;n<726;n++){
    const t=n/30;
    frame(n);
    const ok=(pass,msg)=>{if(!pass)throw Error(n+' '+msg)};
    const r=rect('phone'),m=new DOMMatrix(getComputedStyle(el('phone')).transform);
    ok(m.b===0&&m.c===0&&m.a>0&&m.d>0,'rotation');
    if(n<510)ok(Math.abs(r.height-1100)<.1&&inside(r),'device');
    if(n>=525&&n<=579)ok(Math.abs(r.height-1760)<.1&&inside(r),'zoom');
    if(t<3||t>=12)ok(a('night')===0&&a('clock')===0,'day');
    if(t>=3.6&&t<=11.4)ok(a('night')>.999,'night');
    if(t>=12.6&&t<=14.2)ok(getComputedStyle(el('cloud')).filter.includes('grayscale(1)'),'grey');
    if(t>=14.4)ok(getComputedStyle(sel('.glass')).filter==='none','colour');
    if(a('pa')>0){
      const txt=el('pa').innerText;
      ok(inside(rect('pa')) && rect('pa').height<125,txt);
      if(a('pa')>=.999)count[txt]=(count[txt]||0)+1;
    }
    if(a('packet')>0)ok(inside(rect('packet')),'packet');
    if(n===310)ok([...document.querySelectorAll('#ribbon i')].filter(e=>+e.style.opacity>.999).length===42,'retention');
    if(n===10||n===530)ok(a(n===10?'banner1042':'banner1043')>0,'notification');
    for(const id of ['banner1042','banner1043'])if(a(id)>.98)ok(el(id).querySelector('b').getBoundingClientRect().right<rect(id).right-4,'overflow');
    if(a('title')>0)ok(inside(rect('title'))&&el('title').scrollWidth<=1080,'title');
    if(n>=636)ok(inside(sel('.cta').getBoundingClientRect()),'cta');
  }
  if(Object.keys(count).length!==3||Object.values(count).some(n=>n<36))throw Error(JSON.stringify(count));
  return {frames:726,count};
 }));
}).catch(e=>{console.error(e);process.exitCode=1});
