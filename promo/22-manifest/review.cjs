const fs = require('node:fs');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {cut,play} = require('./montage.cjs');
const manifest = fs.readFileSync('inputs.sha256','utf8').trim().split('\n');
for(const line of manifest) {
  const [hash,source] = line.split('  ');
  if(!fs.existsSync(source)) throw new Error('Скопируйте src из Korzina-22-Source.zip. Отсутствует '+source);
  assert.equal(createHash('sha256').update(fs.readFileSync(source)).digest('hex'),hash,source);
}
const spans = [
  [0,36,'04',0,0],[36,240,'04',0,203],
  [240,276,'01',141,141],[276,660,'01',141,470],
  [660,696,'09',36,36],[696,744,'09',36,83],
  [744,792,'10',234,281],[792,840,'15',66,113],
  [840,888,'16',36,83],[888,936,'13',126,173],
  [936,1080,'03',0,0],[1080,1200,'01',516,635]
];
let count=0;
for(const [a,b,id,from,to] of spans){
  assert.equal(a,count);
  assert.equal(cut(a)[1],from);
  assert.equal(cut(b-1)[1],to);
  for(let i=a;i<b;i++){
    const [source,n,tk]=cut(i);
    assert.equal(source,id);
    assert.equal(tk,b-a===36?i-a:-1);
    if(i!==a) assert([0,1].includes(n-cut(i-1)[1]));
    count++;
  }
}
assert.equal(count,1200);
const touches=[114,132,141,150,162,279,339,423,441,465,477,543,744,762,780,912];
const tests=[...new Set([...touches, ...spans.flatMap(([a,b])=>[a,a+18,b-1]),95,96,501,582,636,979,984,1086,1095,1104])].sort((a,b)=>a-b);
play(tests,async(page,i,[id,n,tk])=>{
 const state = await page.evaluate(()=>{
   const get=id=>document.getElementById(id);
   const on=o=>!!(o && o.getClientRects().length && getComputedStyle(o).visibility!=='hidden' && +getComputedStyle(o).opacity>0);
   const title=get('manifest');
   return {
      text:on(title)?title.innerText.replace(/\s+/g,' ').trim():'',
      captions:['pa','tk','title'].some(k=>on(get(k))),
      ring:on(get('ring')),
      count:get('mosaic')?[...get('mosaic').children].filter(on).length:0,
      end:on(get('end'))?[...get('end').children].filter(on).length:0
   };
 });
 assert(!state.captions);
 if(touches.includes(i)) assert(state.ring, 'Нет нажатия в кадре '+i);
 if(tk===18) assert.equal(state.text,{'04':'У вас есть товар','01':'Теперь — свой магазин','09':'И повод вернуться'}[id]);
 assert.equal(state.end,[1080,1086,1095,1104].filter(at=>i>=at).length);
 if(id==='03')assert.equal(state.count,Array.from({length:9},(_,j)=>936+Math.round(5.4*j)).filter(at=>at<=i).length);
}).then(()=>console.log(manifest.length,'inputs,',count,'timeline frames,',tests.length,'screen tests passed.')).catch(e=>{console.error(e);process.exitCode=1});
