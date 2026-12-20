const el = (id) => document.getElementById(id),
  scale = 1500 / 870;
const path = (d, s = 24) =>
  '<svg viewBox="0 0 24 24" width="' +
  s +
  '" height="' +
  s +
  '" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  d +
  '"/></svg>';
function phone(id, html) {
  el("scene").insertAdjacentHTML(
    "beforeend",
    '<div class="phone" id="' +
      id +
      '"><i class="side"></i><div class="glass">' +
      html +
      '<div class="status"><span>9:41</span><svg width="81" height="17" viewBox="0 0 81 17" fill="currentColor"><path d="M0 10h3v5H0zm5-3h3v8H5zm5-3h3v11h-3zm5-3h3v14h-3z"/><path d="M24 6q9-8 18 0m-15 3q6-5 12 0m-9 3q3-3 6 0" stroke="currentColor" fill="none" stroke-width="2.4"/><circle cx="33" cy="14" r="1.2"/><rect x="49" y="2" width="26" height="13" rx="4" stroke="currentColor" fill="none"/><rect x="51" y="4" width="22" height="9" rx="2"/><rect x="77" y="6" width="2" height="5" rx="1"/></svg></div><div class="island"></div><div class="handle"></div></div></div>',
  );
}

const topBar =
  '<div class="mini"><div class="panel telegram">Закрыть<strong>Лавка у Марины</strong>' +
  path("M2 12a10 10 0 0 1 20 0a10 10 0 0 1-20 0M7 12h.1M12 12h.1M17 12h.1") +
  "</div></div>";

const clamp = (x) => Math.min(1, Math.max(0, x));
function ease(t, a, b) {
  const x = clamp((t - a) / (b - a));
  if (x === 0 || x === 1) return x;
  let lo = 0,
    hi = 1,
    m;
  for (let i = 0; i < 17; i++) {
    m = (lo + hi) / 2;
    if (3 * m * (1 - m) * (0.65 * (1 - m) + 0.35 * m) + m ** 3 < x) lo = m;
    else hi = m;
  }
  return m * m * (3 - 2 * m);
}
const pink = ["#FF004D", "#FF7A1A"],
  green = ["#14824A", "#70CB78"],
  sea = ["#1256BF", "#47B6EC"];
function mix(a, b, t) {
  return a.map(
    (hex, k) =>
      "#" +
      [1, 3, 5]
        .map((j) =>
          Math.round((1 - t) * parseInt(hex.slice(j, j + 2), 16) + t * parseInt(b[k].slice(j, j + 2), 16))
            .toString(16)
            .padStart(2, "0"),
        )
        .join(""),
  );
}
function palette(t) {
  let p = mix(pink, green, ease(t,21.7,22));
  p=mix(p,sea,ease(t,22.5,22.8));
  return mix(p,pink,ease(t,23.3,23.6));
}
function ground(sec, t) {
  const [a, b] = palette(t);
  const mid = mix([a], [b], 0.5)[0],
    offset = 3.6 * Math.sin((Math.PI * sec) / 6);
  el("ground").style.background =
    "linear-gradient(" + a + " 0%," + mid + " " + (50 + offset) + "%," + b + " 100%)";
}

const swatches=['#ea3c61','#ed8a2b','#208654','#2467c9','#8953c4'];
const sections=[
  ['Баннеры',3.6,7.6,[4.2,5]],
  ['Категории',8.1,12.2,[8.6,9,9.4,9.8,10.2],[10.8,11.6]],
  ['Подборки',12.6,16.7,[13,13.5,14,14.5],[15.3,16.1]],
  ['Бренды',17.1,20.7,[17.6,18.2,18.8]],
  ['Цвет витрины',21.1,23.7,[],[],[21.6,22.4,23.2]]
];
const choices=[2,3,0];
el('control').innerHTML='<header><span id="label"></span><div id="add">'+
  path('M12 4v16M4 12h16',42)+'Добавить</div><div id="colors">'+
  swatches.map(v=>'<i style="background:'+v+'"></i>').join('')+
  '</div></header><div id="options">Показывать на главной<div id="toggle"><i></i></div></div>';
const img=k=>'<img id="'+k+'" src="assets/demo/'+k+'.webp">';
const rail=(k,n)=>'<div id="'+k+'Row">'+img(k)+Array.from({length:n},(_,i)=>img(k+i)).join('')+'</div>';
phone('mobile',topBar+'<div class="screen"><div id="page">'+
  img('berry')+img('bake')+el('quickTemplate').innerHTML+rail('cat',5)+rail('col',4)+
  '<div id="catalog">'+img('goods')+'</div>'+rail('brand',3)+img('about')+'</div>'+
  el('shopTemplate').innerHTML+img('search')+img('cart')+'</div>');
const style=(id,props)=>Object.assign(el(id).style,props);
function place(id,x,y,opacity=1,z=1){
  style(id,{transform:'translate('+x+'px,'+y+'px) scale('+z+')',opacity});
}
style('catalog',{width:'390px',overflow:'hidden'});
style('shop',{boxShadow:'0 -15px 0 15px #f3f3f3'});
place('search',12,680);place('cart',180,680);
for(const key of ['cat','col','brand'])style(key+'Row',{width:'390px',overflow:'hidden'});

// All motion uses scenario time. The title holds the assembled shop for 36 frames.
function row(t,key,index,y,height,w,step,fullX) {
  const [, , ,adds,switches]=sections[index];
  const fly=ease(t,2.5+index*.2,2.7+index*.2);
  const returning=t>=3.5;
  const growth=adds.map(a=>returning?ease(t,a+.1,a+.4):1);
  const show=switches ? 1-ease(t,switches[0]+.1,switches[0]+.4)+ease(t,switches[1]+.1,switches[1]+.4):1;
  const visibility=(returning?growth[0]:1-fly)*show;
  const slide=returning?0:fly;
  place(key+'Row',425*slide,y,show);
  style(key+'Row',{height:(height*show)+'px'});
  place(key,0,0,growth[0]);
  const count=growth.reduce((s,v)=>s+v,0);
  function pos(i,n){
    if(n===adds.length)return fullX[i];
    const gap=(366-w*n)/(n+1);
    return 12+gap+(w+gap)*i;
  }
  const n=Math.max(1,Math.ceil(count));
  for(let i=0;i<adds.length;i++) {
    const prev=pos(i,Math.max(1,n-1)),next=pos(i,n);
    let x=i>=n-1?next:prev+(next-prev)*growth[n-1];
    if(returning && key==='cat')x-=73*(growth[4]-ease(t,11.24,11.55));
    if(returning && key==='col')x-=53.5*(growth[3]-ease(t,15.75,16.1));
    place(key+i,x,52,growth[i],.8+.2*growth[i]);
  }
  return y+height*visibility;
}
function storefront(t) {
  const fly=ease(t,2.5,2.7);
  const first=t<3.5?1:ease(t,4.3,4.6);
  const second=t<3.5?1:ease(t,5.1,5.4);
  const left=t<3.5?425*fly:0;
  const paging=ease(t,5.8,6.3)-ease(t,6.9,7.4);
  const x=12+left-264*paging+27.5*(1-second);
  place('berry',x,56,first,.8+.2*first);
  place('bake',x+319,56,second,.8+.2*second);
  const top=56+172*(t<3.5?1-fly:first);
  place('shortcuts',0,top);
  let y=row(t,'cat',1,top+56,185.4,81.36,89.36,[12,101.36,190.72,280.08,369.44]);
  y=row(t,'col',2,y,235.8,99,107,[12,118.9,225.7,332.6]);
  // While unpacking the sections, reveal the bottom rail beneath the first
  // pair of products. The order of the store's sections stays unchanged.
  const fold=ease(t,2.84,3.08)-ease(t,3.30,3.5);
  const products=989-630*fold;
  place('catalog',0,y);
  style('catalog',{height:products+'px'});
  y=row(t,'brand',3,y+products+12,200,87,109.5,[42,151,261]);
  place('about',0,y,t<3.5?1-ease(t,2.5,2.7):ease(t,18.9,19.2));
  const intro=1305*(ease(t,.3,1.18)-ease(t,1.42,2.3));
  const collections=172*(ease(t,12.55,12.98)-ease(t,16.65,17.55));
  const brands=1405*(ease(t,16.65,17.55)-ease(t,20.68,21.58));
  const final=1305*(.5-.5*Math.cos(Math.PI*clamp((t-24.2)/2.6)));
  place('page',0,-intro-collections-brands-final);
  const zoom=ease(t,19.4,19.9)-ease(t,19.9,20.4);
  style('mobile',{transform:'translateY('+(-265*zoom)+'px) scale('+(scale*(1+.6*zoom))+')'});
  // Only change storefront accent controls. No change to product photography.
  const a=ease(t,21.7,22)-ease(t,22.5,22.8);
  const b=ease(t,22.5,22.8)-ease(t,23.3,23.6);
  const matrix=[234,70,99].flatMap((v,i)=>{
    const delta=(a*([32,134,84][i]-v)+b*([36,103,201][i]-v))/164;
    return [Number(i===0)+delta,Number(i===1)-delta,Number(i===2),0,0];
  });
  el('accentMatrix').setAttribute('values',matrix.concat([0,0,0,1,0]).join(' '));
  for(const k of ['cart','shortcuts'])style(k,{filter:(a||b)?'url(#tint)':'none'});
}
function control(t) {
  style('ring',{display:'none'});
  const section=sections.find(s=>t>=s[1]&&t<s[2]+.3);
  if(!section){style('control',{display:'none'});return}
  const [label,enter,exit,adds,toggles=[],colors=[]]=section;
  const off=1-ease(t,enter,enter+.4)+ease(t,exit,exit+.3);
  style('control',{display:'flex',transform:'translateY('+(590*off)+'px)'});
  el('label').textContent=label;
  style('label',{fontSize:colors.length?'46px':'54px'});
  style('options',{display:toggles.length?'flex':'none'});
  style('add',{display:adds.length?'flex':'none'});
  style('colors',{display:colors.length?'flex':'none'});
  function touch(action,item){
    const delta=t-action;
    if(delta>=-1e-7&&delta<.2){
      const r=item.getBoundingClientRect(),d=120-40*clamp(delta/.15);
      style('ring',{display:'block',width:d+'px',height:d+'px',left:r.x+r.width/2+'px',top:r.y+r.height/2+'px',opacity:.6*(1-clamp((delta-.1)/.1))});
    }
    return ease(delta,.1,.17)-ease(delta,.17,.29);
  }
  const pulse=adds.reduce((v,a)=>v+touch(a,el('add')),0);
  style('add',{transform:'scale('+(1-.065*pulse)+')',filter:'brightness('+(1-.12*pulse)+')'});
  if(toggles.length){
    const on=1-ease(t,toggles[0]+.1,toggles[0]+.31)+ease(t,toggles[1]+.1,toggles[1]+.31);
    style('toggle',{background:mix(['#dedfe4'],['#31bf64'],on)[0]});
    el('toggle').firstChild.style.transform='translateX('+(48*on)+'px)';
    toggles.forEach(a=>touch(a,el('toggle')));
  }
  if(colors.length){
    let selected=0;
    colors.forEach((a,i)=>{
      touch(a,el('colors').children[choices[i]]);
      if(t>=a+.1)selected=choices[i];
    });
    [...el('colors').children].forEach((o,i)=>o.style.boxShadow=i===selected?'0 0 0 4px '+swatches[i]:'none');
  }
}
// Extend the accepted timeline at the empty header and after the two banners.
// In all four inserts the controls and the corresponding storefront share one clock.
document.querySelector('.glass').insertAdjacentHTML('beforeend',
  '<div class="lens" id="identityFocus"></div><div class="lens" id="quickFocus"></div>');
const inserts = [
  ['logos',4.7,6.6,5.6,'newLogo'],
  ['edit',6.9,9.6,7.6,'pencil'],
  ['favorite',14.4,17.3,15.4,'enable'],
  ['bundle',17.7,20.8,18.7,'publish'],
];
const shopName="Лавка у Марины";
function shotClock(sec) {
  const hold=(start,duration)=>Math.max(0,Math.min(duration,sec-start));
  return sec-hold(2.5,1.2)-hold(4.7,5.2)-hold(14.4,7.6);
}
function buildHeader(sec){
  const reset=ease(sec,4.26,4.65);
  const logo=1-reset+ease(sec,5.7,6.04);
  const n=sec<4.5?shopName.length:Math.min(shopName.length,5+Math.floor(12*Math.max(0,sec-7.7)+1e-5));
  const name=shopName.slice(0,n);
  el('storeName').textContent=name;
  el('entry').textContent=name;
  el('initial').style.opacity=1-logo;
  el('wheat').style.opacity=logo;
  el('wheat').style.transform='scale('+(.78+.22*logo)+')';
  el('oldLogo').classList.toggle('picked',logo<.5);
  el('newLogo').classList.toggle('picked',logo>=.5);
  el('mark').classList.toggle('active',sec>=5.7&&sec<6.78);
  el('storeName').classList.toggle('active',sec>=7.7&&sec<9.4);
  el('field').classList.toggle('typing',sec>=7.7&&sec<9.4);
  el('entry').style.setProperty('--caret',sec>=7.7&&sec<9.4&&(sec<8.6||sec>8.9&&sec<9.22)?1:0);
}
// QuickHome order for a new buyer with no orders, cashback balance or recurring plan.
// Reserve space before fading in the label so the adjacent chips never overlap.
function quickLinks(sec){
  const reset=1-ease(sec,4.06,4.43);
  const star=reset+ease(sec,15.5,15.94);
  const packs=reset+ease(sec,18.8,19.30);
  let right=0;
  const chips=[['orders',1],['star',star],['saved',1],['sale',1],['packs',packs]];
  for(const [id,growth] of chips){
    const obj=el(id);
    const w=obj.offsetWidth;
    const show=clamp((growth-.57)/.43);
    const glow=(id==='star'&&sec>=15.8&&sec<17.08)||(id==='packs'&&sec>=19.12&&sec<20.78);
    obj.classList.toggle('glow',glow);
    style(id,{marginRight:(8-(w+8)*(1-growth))+'px',opacity:show,transform:'translateX('+(-w*.5*(1-growth))+'px) scale('+(.68+.32*growth)+')'});
    right+=(w+8)*growth;
  }
  const scroll=ease(sec,17.1,17.97)-ease(sec,20.81,21.86);
  place('rail',-scroll*Math.max(0,right-8-366),0);
  const reverse=sec>20;
  const motion=reverse?ease(sec,20.81,21.86):ease(sec,17.1,17.97);
  const alpha=reverse?ease(sec,20.7,20.87)-ease(sec,21.49,21.7):ease(sec,17.03,17.15)-ease(sec,17.65,17.85);
  style('swipe',{left:(reverse?78+233*motion:302-183*motion)+'px',opacity:alpha});
}
function extras(sec) {
  buildHeader(sec);
  quickLinks(sec);
  const focusTop=ease(sec,4.70,5.20)-ease(sec,9.4,9.9);
  const focusQuick=ease(sec,14.4,14.9)-ease(sec,21.5,22);
  style('identityFocus',{opacity:focusTop});
  style('quickFocus',{opacity:.87*focusQuick});
  if (focusTop||focusQuick) {
    const zoom=scale*(1+.6*(focusTop+focusQuick));
    style('mobile',{transform:'translate('+(13*focusTop)+'px,'+(470*focusTop+205*focusQuick)+'px) scale('+zoom+')'});
  }
  const current=inserts.find(([,a,b])=>sec>=a&&sec<b+.3);
  if(!current){style('settings',{display:'none'});return}
  const [id,a,b,tap,target]=current;
  const off=1-ease(sec,a,a+.4)+ease(sec,b,b+.3);
  style('settings',{display:'flex',transform:'translateY('+(590*off)+'px)'});
  inserts.forEach(([k])=>style(k,{display:k===id?'flex':'none'}));
  const delta=sec-tap;
  const done=delta>=.1-1e-7;
  if(id==='favorite'||id==='bundle'){
    const status=done?path('M5 12l5 5L20 7',38)+(id==='favorite'?'Включено':'Опубликовано'):id==='favorite'?'Включить':'Опубликовать';
    if(el(target).dataset.state!==status){
      el(target).innerHTML=status;
      el(target).dataset.state=status;
    }
    el(target).classList.toggle('done',done);
  }
  const pulse=ease(delta,.1,.18)-ease(delta,.18,.3);
  style(target,{transform:'scale('+(1-.08*pulse)+')'});
  if(delta>=-1e-7&&delta<.2-1e-7) {
    const r=el(target).getBoundingClientRect(),d=120-40*clamp(delta/.15);
    style('ring',{display:'block',width:d+'px',height:d+'px',left:r.x+r.width/2+'px',top:r.y+r.height/2+'px',opacity:.6*(1-clamp((delta-.1)/.1))});
  }
}

function frame(n){
  const sec=n/30,t=Math.round(shotClock(sec)*30)/30;
  ground(sec,t);
  storefront(t);
  control(t);
  extras(sec);
  const tk=sec-2.5;
  const blur=tk>=0?1-ease(tk,.95,1.2):0;
  style('scene',{visibility:n<1230?'visible':'hidden',filter:blur?'blur('+31*blur+'px) brightness('+(1-.45*blur)+')':'none'});
  style('title',{opacity:ease(tk,.12,.42)-ease(tk,.9,1.1),transform:'translateY(calc(-50% - '+60*ease(tk,.9,1.1)+'px))'});
  style('end',{opacity:n>=1230?1:0});
  Array.from(el('end').children).forEach((o,j)=>{
    o.style.opacity=n>=[1230,1236,1245,1254][j]?1:0;
    if(!j)o.style.transform='scale('+(.8+.2*ease(t,27,27.2))+')';
  });
}
