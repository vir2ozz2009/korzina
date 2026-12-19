/* One tick = 1/30 second. No wall-clock animation. */
const range = (t, a, b) => clamp((t-a)/(b-a));
const between = (t, a, b, c, d) => Math.min(range(t, a, b), range(t, d, c));
const bell = (n, price) => '<div class="banner" id="banner'+n+'"><img alt="" src="assets/mark.png"><div><strong>Лавка у Марины</strong><b>Новый заказ №'+n+' · '+price+' ₽</b></div><small>сейчас</small></div>';
const shots = [0,1,2].map(i => '<img alt="" id="shot'+i+'" src="assets/orders'+i+'.webp">').join('');
phone('phone','<div class="capture">'+shots+'</div>'+bell(1042,450)+bell(1043,640));
el('cloudName').textContent = labels.cloud;
sel('.ok').innerHTML = path("M5 12l4.6 4.7L19 7.2",54);
const icons=[
 ['Товары','M3 6.8 12 2l9 4.8v10L12 22l-9-5.2z M3 6.8l9 5 9-5M12 12v10M7.5 4.4l9 5V13'],
 ['Покупатели','M3 20a6 6 0 0 1 12 0 M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4.2a4 4 0 0 1 0 7.6 M17 14.4a6 6 0 0 1 4 5.6'],
 ['Заказы','M5 3h14v19l-3.5-2-3.5 2-3.5-2L5 22zM9 8h6m-6 4h6m-6 4h3']
];
el('packet').innerHTML=icons.map(([name,d])=>'<div aria-label="'+name+'">'+path(d,60)+'</div>').join('');
el('days').innerHTML='<i></i>'.repeat(30);
el('months').innerHTML='<i></i>'.repeat(12);
function notice(number,t,start,end){
  let a=between(t,start,start+.14,end-.19,end);
  style('banner'+number,{opacity:a,transform:'translateY('+(-92*(1-a))+'px)'});
}
function handset(t,grey) {
  const zoom=ease(t,17,17.5)-ease(t,19.3,19.8);
  const s=(1100/870)*(1+.6*zoom);
  const dx=-231*(1-zoom), dy=1560*ease(t,19.8,20.2);
  style('phone',{transform:'translate('+dx+'px,'+dy+'px) scale('+s+')'});
  sel('.glass').style.filter=grey;
  style('shot1',{opacity:range(t,.3,.43)});
  style('shot2',{opacity:range(t,17.6,17.73)});
  notice(1042,t,.3,2.94);
  notice(1043,t,17.6,19.82);
}
function caption(t,start,end,text,x,y,above=false) {
  start -= 1/30; /* Keep at least 36 fully legible frames after fading. */
  if (t<start || t>=end) return;
  const phase=range(t,start,start+.25);
  const box=el('pa');
  const span=sel('#pa span');
  if(span.textContent!==text) span.textContent=text;
  const w=box.offsetWidth;
  const left=Math.min(1020-w,Math.max(60,x-w*.5));
  box.classList.toggle('up',above);
  box.style.setProperty('--x',Math.max(68,Math.min(w-68,x-left))+'px');
  style('pa',{left:left+'px',right:'auto',top:(above?y-124:y)+'px',opacity:Math.min(phase,range(t,end,end-.2)),transform:'scale('+(.92+.08*phase)+')'});
}
function storage(t,grey) {
  const a=ease(t,1,1.34), b=ease(t,3.8,4.18), outgoing=ease(t,17,17.5);
  const fade=between(t,2,2.28,2.67,3.04);
  style('diagram',{transform:'translateX('+(outgoing*510)+'px)'});
  style('link',{opacity:a*(1-outgoing)});
  style('route',{strokeDashoffset:1-range(t,1,1.5)});
  style('shield',{opacity:fade,transform:'scale('+(.90+.10*ease(t,2,2.35))+')'});
  style('cloud',{opacity:a,transform:'scale('+(.9+.1*a)+')',filter:grey});
  style('safe',{opacity:b,transform:'scale('+(.90+.1*b)+')'});
  const shut=ease(t,5.8,6);
  el('door').setAttribute('transform','translate(24 0) scale('+(.25+.75*shut)+' 1) translate(-24 0)');
  el('dial').setAttribute('transform','rotate('+(45*shut)+' 78 74)');
  const ribbon=el('ribbon');
  ribbon.style.opacity=between(t,8,8.18,11.6,12);
  for(const [id,start,duration] of [['days',8,1.5],['months',9.5,.8]]){
    const group=el(id).children;
    const count=group.length;
    for(let i=0;i<count;i++){
      const u=range(t,start+(i/count)*duration,start+((i+1)/count)*duration);
      const bit=group[(i%3)*count/3+Math.floor(i/3)];
      bit.style.opacity=.14+.86*u;
      bit.style.transform='scale('+(.78+.22*u)+')';
    }
  }
  caption(t,9.6,11.4,'30 дней и 12 месяцев',833,1432);
}
// The same three cards travel back via the cloud to the original order.
function transfer(t){
  const back=t>10;
  const p=back?range(t,13.2,14.2):range(t,4.6,5.8);
  const u=.5-.5*Math.cos(Math.PI*p);
  let x,y;
  if(!back) {
    x=833-103*Math.sin(Math.PI*u);y=597+500*u;
  }else if(u<.54){
    const q=u/.54;
    x=833+78*Math.sin(Math.PI*q);y=1097-500*q;
  }else {
    const q=(u-.54)/.46;
    x=833-524*q;y=597+336*q-100*Math.sin(Math.PI*q);
  }
  const grow=Math.min(range(p,0,.2),range(p,1,.78));
  style('packet',{opacity:grow*(back ? .98 : .90),transform:'translate('+(x-116)+'px,'+(y-73)+'px) scale('+(.42+.58*grow)+')'});
  if(!back)caption(t,5,6.6,'Каждую ночь — копия',x,Math.min(960,y-111),true);
  else caption(t,13.8,15.4,labels.restore,x,Math.min(1062,y+112));
}
function message(at, closing){
  const id = closing?'last':'first';
  const p=el(id);
  style('first',{visibility:closing?'hidden':'visible'});
  style('last',{visibility:closing?'visible':'hidden'});
  const arrive=closing?ease(at,-.1,.32):1;
  const out=ease(at,4.63,5);
  style('message',{opacity:arrive*(1-out),visibility:(at<-.1||at>5)?'hidden':'visible'});
  if(at<-.1||at>5)return;
  const rise=ease(at,0,.49);
  const sub=range(at,.32,.66);
  const icon=p.querySelector('.emblem');
  icon.style.transform='translateY('+(21*(1-rise)-10*at/5)+'px) scale('+(.9+.1*rise)+')';
  const h=p.querySelector('h1');
  h.style.transform='translateY('+(22*(1-rise))+'px)';
  h.style.opacity=.78+.22*rise;
  const detail=p.querySelector('p');
  detail.style.opacity=sub;
  detail.style.transform='translateY('+(18*(1-sub))+'px)';
  style('hasp',{transform:'translateY('+(-14*(1-ease(at,.13,.49)))+'px)'});
  style('tick',{strokeDashoffset:1-ease(at,.41,.86),opacity:range(at,.4,.55)});
  style('awning',{transform:'scaleY('+(.7+.3*rise)+')'});
  style('verified',{transform:'scale('+ease(at,.35,.8)+')'});
}

function frame(n){
  const real=n/30,t=(n-150)/30;
  const end=n>=900;
  const drift=50+5*Math.sin(2*Math.PI*t/12);
  const night=ease(t,3,3.6)-ease(t,11.4,12);
  const g=ease(t,12.2,12.6)-ease(t,14.2,14.4);
  const grey=g?'grayscale('+g+') brightness('+(1-.22*g)+')':'none';
  style('ground',{background:real>=29.63?'linear-gradient(#ff004d,#ff7a1a)':'linear-gradient(#8ea2ff,#bb9fff '+drift+'%,#e79bff)'});
  style('night',{opacity:night});
  style('clock',{opacity:night,transform:'translateY('+(-20*(1-night))+'px)'});
  style('pa',{opacity:0});
  handset(t,grey);
  storage(t,grey);
  transfer(t);
  message(real<12?real:real-25, real>=12);
  style('end',{opacity:+end});
  [...el('end').children].forEach((o,i)=>{
    o.style.opacity=+(n>=[900,906,924][i]);
    if(!i)o.style.transform='scale('+(.8+.2*ease(n,900,906))+')';
  });
}
