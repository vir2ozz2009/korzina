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
