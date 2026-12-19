// 30 fps. Coordinates refer to the original 390 × 768 (paired phones 350 × 768) capture.
const pairScale = 1180 / 870;
const pic = (id) => '<img id="' + id + '" alt="" src="assets/' + id + '.webp">';
const screen = (html) => '<div class="screen">' + html + '</div>';
const editSteps = [
  [0, "editor"], [263, "focused"], [279, "one"], [282, "twelve"], [285, "discount"],
  [321, "period"], [402, "dates"], [425, "start"], [461, "through"], [815, "saved"],
];
phone("opening", screen(pic("home") + '<div id="before">' + pic("beforeLong") +
  '<img id="fixedHeader" alt="" src="assets/before.webp">' + pic("cartLayer") + '</div>'));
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
  [260, "seller", 110, 276],
  [399, "seller", 330, 351],
  [562, "seller", 195, 569],
  [812, "seller", 195, 676],
  [1002, "order", 159, 311],
  [1047, "order", 348, 311],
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
  show("home",n<108);
  style("before",{display:n>=99?"block":"none",transform:"translateX("+(1-ease(n,99,108))*100+"%)"});
  // Scroll by one row plus the top margin. Leave the heading and the action bar fixed.
  const scroll=(1-Math.cos(Math.PI*clamp((n-122)/37)))/2;
  style("beforeLong",{transform:"translateY("+(-405*scroll)+"px)"});
  show("after",n<1005);
  show("plus1",n>=1005 && n<1050);
  show("plus2",n>=1050);
}
function product(n) {
  const current=editSteps.findLast(([at])=>n>=at)[1];
  for(const [,id] of editSteps) show(id,current===id);
  el("seller").classList.toggle("editing",n<815);
  const pos = {focused:44,one:52,twelve:61,discount:72}[current];
  style("caret",{display:pos && n<318 && ((n-263)%15<9 || n>=279 && n<=288)?"block":"none",
    left:(pos||0)+"px"});
  const progress = ease(n,565,579)-ease(n,815,828);
  style("preview",{display:progress?"block":"none",transform:"translateY("+(1-progress)*800+"px)"});
  // The actual sheet has a fixed header above its scrollable body.
  style("long",{transform:"translateY("+(-776*ease(n,681,725))+"px)"});
}
function split(n) {
  show("b2",n<903);
  show("noCroissant2",n>=903 && n<915);
  show("slide",n>=903 && n<915);
  const shift=1-(1-clamp((n-903)/12))**2;
  style("croissantLayer2",{opacity:clamp(.22+shift),transform:"translateY(-"+(1-shift)*39+"px)"});
  show("a2",n>=915);
  const t=ease(n,851,863);
  style("clock",{opacity:Math.min(ease(n,851,859),clamp((912-n)/6)),
    transform:"translate(-50%,"+(1-t)*96+"px) scale("+(.94+.06*t)+")"});
}
function camera(n) {
  function place(id,visible,x,y,z) {
    style(id,{display:visible?"block":"none",transform:"translate("+x+"px,"+y+"px) scale("+z+")"});
  }
  const shopZoom=ease(n,7,22), list=ease(n,99,114);
  place("opening",n<188,-17*shopZoom*(1-list),-1900*ease(n,176,188)+shopZoom*(15-93*list),
    scale*(1+.44*shopZoom-.135*list));
  const form=ease(n,230,245), detail=ease(n,585,600)-ease(n,663,678);
  const setting=form-ease(n,565,585);
  const summary=ease(n,688,724), away=ease(n,815,830);
  place("seller",n>=176 && n<852,14*detail,
    1900*(1-ease(n,176,188))-1900*ease(n,840,852)
      +14*form+40*setting+8*detail-106*(summary-away),
    scale*(1+.45*form-.04*setting+.075*detail-.12*summary+.12*away));
  const dx=pairScale*188+20, dy=-90+1730*(1-ease(n,840,852))-1730*ease(n,969,981);
  place("left",n>=840 && n<981,-dx,dy,pairScale);
  place("right",n>=840 && n<981,dx,dy,pairScale);
  const buy=ease(n,977,992), bag=ease(n,1059,1077);
  place("order",n>=969 && n<1143,-57*bag,1900*(1-ease(n,969,981))+
    36*buy-600*bag+2680*ease(n,1131,1143),scale*(1+.48*buy+.12*bag));
}
const highlights=[
  // start, end, phone, x, y, width, height, radius
  [12,100,"opening",262,228,106,44,24],
  [246,265,"seller",28,254,334,44,23],
  [343,410,"seller",28,331,334,41,23],
  [414,448,"seller",28,412,334,41,23],
  [449,493,"seller",28,493,334,41,23],
  [503,566,"seller",28,547,334,44,23],
  [605,664,"seller",28,484,122,31,13],
  [743,816,"seller",12,652,366,48,25],
  [1076,1130,"order",180,708,198,48,25]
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
  [244,320,"seller",104,296,false,"Вы можете задать<br><b>скидку на товар</b>"],
  [324,403,"seller",195,373,false,"<b>Без срока</b> или <b>по датам</b>"],
  [497,565,"seller",195,588,false,"Сначала — <b>предпросмотр</b>"],
  [726,815,"seller",195,428,true,"Чтобы применить скидку,<br><b>нажмите «Сохранить»</b>"],
  [913,969,"right",90.5,469,false,"Скидка <b>включилась сама</b>"],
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
  const left=id==="right"?1032-width:id==="opening"?50:!above && (a===497 || a===244)?r.left+24:540-width/2;
  const tip=r.left+x*k-left;
  el("pa").style.setProperty("--tip",tip+"px");
  style("pa",{left:left+"px",top:r.top+y*k+(above?-43-el("pa").offsetHeight:43)+"px",
    opacity:Math.min(p,clamp((b-n)/7)),transform:"scale("+(.92+.08*p)+")"});
}
function frame(n) {
  const final=n>=1143, mid=50+3.6*Math.sin(Math.PI*n/180);
  style("ground",{background:final?"linear-gradient(#ff004d,#ff7a1a)":
    "linear-gradient(#ff8fa3,#ffaa97 "+mid.toFixed(2)+"%,#ffc48a)"});
  show("scene",!final);
  camera(n); shop(n); product(n); split(n); focusAt(n); touch(n); caption(n);
  const title=ease(n,181,190)-ease(n,230.5,239.5);
  style("seller",{filter:title?"blur("+11*title+"px)":"none"});
  style("title",{opacity:title,visibility:title?"visible":"hidden"});
  style("end",{opacity:+final});
  [...el("end").children].forEach((node,i)=>{
    node.style.opacity=+(n>=[1143,1149,1158,1167][i]);
    if (!i) node.style.transform="scale("+(.8+.2*ease(n,1143,1149))+")";
  });
}
