// 30 fps. Coordinates refer to the original 390 × 768 (paired phones 350 × 768) capture.
const pairScale = 1180 / 870;
const pic = (id) => '<img id="' + id + '" alt="" src="assets/' + id + '.webp">';
const screen = (html) => '<div class="screen">' + html + '</div>';
const editSteps = [
  [0, "editor"], [308, "focused"], [324, "one"], [327, "twelve"], [330, "discount"],
  [366, "period"], [447, "dates"], [470, "start"], [506, "through"], [860, "saved"],
];
phone("opening", screen(pic("home") + pic("before")));
phone("seller", screen(editSteps.map(([,id]) => pic(id)).join("") + '<i id="caret"></i>' +
  '<div id="preview">' + pic("long") + pic("during") + '</div>'));
phone("left", screen(pic("s2")));
phone("right", screen(pic("b2") + pic("noCroissant2") +
  '<div id="slide">' + pic("croissantLayer2") + '</div>' + pic("a2")));
phone("order", screen(pic("after") + pic("plus1") + pic("plus2")));
for (const id of ["left","right"]) el(id).classList.add("pair");
sel(".ok").innerHTML = path("M5 12l5 5 9-11",56).replace("1.9","2.8");
const focusBox = document.createElement("i");
focusBox.id = "focus";
const taps = [
  [96, "opening", 315.11, 250],
  [305, "seller", 110, 276],
  [444, "seller", 330, 351],
  [607, "seller", 195, 569],
  [857, "seller", 195, 676],
  [1047, "order", 159, 311],
  [1092, "order", 348, 311],
];
const activeAt = (items,n) => items.find(([a,b]) => n>=a && n<b);
function touch(n) {
  ring.remove();
  const active = taps.find(([f]) => n>=f && n<f+7.2);
  if (!active) return;
  const [f,id,x,y] = active, age = n-f;
  const k = sel("#"+id+" .screen").getBoundingClientRect().width/390;
  const d = (120 - 40 * clamp(age/4.5))/k;
  Object.assign(ring.style, {
    left:x+"px",top:54+y+"px",width:d+"px",height:d+"px",
    opacity:.6*clamp((7.2-age)/2.7),borderWidth:6/k+"px"
  });
  sel("#"+id+" .glass").append(ring);
}
function shop(n) {
  show("home",n<111);
  style("before",{display:n>=99?"block":"none",transform:"translateX("+(1-ease(n,99,111))*100+"%)"});
  show("after",n<1050);
  show("plus1",n>=1050 && n<1095);
  show("plus2",n>=1095);
}
function product(n) {
  const current=editSteps.findLast(([at])=>n>=at)[1];
  for(const [,id] of editSteps) show(id,current===id);
  el("seller").classList.toggle("editing",n<860);
  const pos = {focused:44,one:52,twelve:61,discount:72}[current];
  style("caret",{display:pos && n<363 && ((n-308)%15<9 || n>=324 && n<=333)?"block":"none",
    left:(pos||0)+"px"});
  const progress = ease(n,610,624)-ease(n,860,873);
  style("preview",{display:progress?"block":"none",transform:"translateY("+(1-progress)*800+"px)"});
  // The actual sheet has a fixed header above its scrollable body.
  style("long",{transform:"translateY("+(-776*ease(n,726,770))+"px)"});
}
function split(n) {
  show("b2",n<948);
  show("noCroissant2",n>=948 && n<960);
  show("slide",n>=948 && n<960);
  const shift=1-(1-clamp((n-948)/12))**2;
  style("croissantLayer2",{opacity:clamp(.22+shift),transform:"translateY(-"+(1-shift)*39+"px)"});
  show("a2",n>=960);
  const t=ease(n,896,908);
  style("clock",{opacity:Math.min(ease(n,896,904),clamp((957-n)/6)),
    transform:"translate(-50%,"+(1-t)*96+"px) scale("+(.94+.06*t)+")"});
}
function camera(n) {
  function place(id,visible,x,y,z) {
    style(id,{display:visible?"block":"none",transform:"translate("+x+"px,"+y+"px) scale("+z+")"});
  }
  const shopZoom=ease(n,7,22), list=ease(n,99,114);
  place("opening",n<213,-17*shopZoom*(1-list),-1900*ease(n,201,213)+shopZoom*(15+22*list),
    scale*(1+.44*shopZoom+.10*list));
  const form=ease(n,272,287), detail=ease(n,630,645)-ease(n,708,723);
  const setting=form-ease(n,610,630);
  const summary=ease(n,733,769), away=ease(n,860,875);
  place("seller",n>=201 && n<897,14*detail,
    1900*(1-ease(n,201,213))-1900*ease(n,885,897)
      +14*form+40*setting+8*detail-106*(summary-away),
    scale*(1+.45*form-.04*setting+.075*detail-.12*summary+.12*away));
  const dx=pairScale*188+20, dy=-90+1730*(1-ease(n,885,897))-1730*ease(n,1014,1026);
  place("left",n>=885 && n<1026,-dx,dy,pairScale);
  place("right",n>=885 && n<1026,dx,dy,pairScale);
  const buy=ease(n,1022,1037), bag=ease(n,1104,1122);
  place("order",n>=1014 && n<1188,-57*bag,1900*(1-ease(n,1014,1026))+
    36*buy-600*bag+2680*ease(n,1176,1188),scale*(1+.48*buy+.12*bag));
}
const highlights=[
  // start, end, phone, x, y, width, height, radius
  [12,100,"opening",262,228,106,44,24],
  [291,310,"seller",28,254,334,44,23],
  [388,455,"seller",28,331,334,41,23],
  [459,493,"seller",28,412,334,41,23],
  [494,538,"seller",28,493,334,41,23],
  [548,611,"seller",28,547,334,44,23],
  [650,709,"seller",28,484,122,31,13],
  [788,861,"seller",12,652,366,48,25],
  [1121,1175,"order",180,708,198,48,25]
];
function focusAt(n) {
  const item=activeAt(highlights,n);
  focusBox.remove();
  if (!item) return;
  const [a,b,id,x,y,w,h,r]=item;
  sel("#"+id+" .screen").append(focusBox);
  style("focus",{left:x+"px",top:y+"px",width:w+"px",height:h+"px",borderRadius:r+"px",
    opacity:Math.min(clamp((n-a+1)/7),clamp((b-n)/6))});
}
const notes=[
  // The tips point to the actual controls, always outside their tap areas.
  [8,99,"opening",315,272,false,"Покупатель открывает<br><b>все скидки</b> одним касанием"],
  [369,448,"seller",195,373,false,"<b>Без срока</b> или <b>по датам</b>"],
  [542,610,"seller",195,588,false,"Сначала — <b>предпросмотр</b>"],
  [771,860,"seller",195,428,true,"Чтобы применить скидку,<br><b>нажмите «Сохранить»</b>"],
  [958,1014,"right",90.5,469,false,"Скидка <b>включилась сама</b>"],
];
function caption(n) {
  const active=activeAt(notes,n);
  if(!active) return style("pa",{opacity:0});
  const [a,b,id,x,y,above,copy]=active;
  const r=sel("#"+id+" .screen").getBoundingClientRect(), k=r.width/(id==="right"?350:390);
  const p=clamp((n-a+1)/7.5);
  el("pa").classList.toggle("above",above);
  if(sel("#pa span").innerHTML!==copy) sel("#pa span").innerHTML=copy;
  const width=el("pa").offsetWidth;
  const left=id==="right"?1032-width:id==="opening"?50:!above && a===542?r.left+24:540-width/2;
  const tip=r.left+x*k-left;
  el("pa").style.setProperty("--tip",tip+"px");
  style("pa",{left:left+"px",top:r.top+y*k+(above?-43-el("pa").offsetHeight:43)+"px",
    opacity:Math.min(p,clamp((b-n)/7)),transform:"scale("+(.92+.08*p)+")"});
}
function frame(n) {
  const final=n>=1188, mid=50+3.6*Math.sin(Math.PI*n/180);
  style("ground",{background:final?"linear-gradient(#ff004d,#ff7a1a)":
    "linear-gradient(#ff8fa3,#ffaa97 "+mid.toFixed(2)+"%,#ffc48a)"});
  show("scene",!final);
  camera(n); shop(n); product(n); split(n); focusAt(n); touch(n); caption(n);
  const title=ease(n,206,218)-ease(n,272,284);
  style("seller",{filter:title?"blur("+11*title+"px)":"none"});
  style("title",{opacity:title,visibility:title?"visible":"hidden"});
  style("end",{opacity:+final});
  [...el("end").children].forEach((node,i)=>{
    node.style.opacity=+(n>=[1188,1194,1203,1212][i]);
    if (!i) node.style.transform="scale("+(.8+.2*ease(n,1188,1194))+")";
  });
}
