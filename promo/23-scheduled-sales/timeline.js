// 30 fps. All event positions are in CSS pixels of the captured shop screen.
const pairScale = 1180 / 870;
const pic = (id, source = id) => '<img id="' + id + '" alt="" src="assets/' + source + '.webp">';
const screen = html => '<div class="screen">' + html + '</div>';
const editSteps = [
  [0, "editor"], [99, "focused"], [108, "one"], [111, "twelve"], [113, "discount"],
  [179, "period"], [285, "dates"], [306, "start"], [342, "through"], [381, "saved"],
];
phone("opening", screen(pic("home") + pic("before")));
phone("seller", screen(editSteps.map(([,id]) => pic(id)).join("") + '<i id="caret"></i>' + pic("preview")));
phone("left", screen(pic("s2")));
phone("right", screen(pic("b2") + pic("noCroissant2") +
  '<div id="slide">' + pic("croissantLayer2") + '</div>' + pic("a2")));
phone("order", screen(pic("homeafter") + pic("after") + pic("plus1") + pic("plus2")));
for (const id of ["left", "right"]) el(id).classList.add("pair");
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9","2.8");
const taps = [
  [18, "opening", 315.11, 250],
  [96, "seller", 131, 464],
  [282, "seller", 330, 351],
  [378, "seller", 195, 732],
  [552, "order", 315.11, 250],
  [582, "order", 159, 311],
  [600, "order", 348, 311],
];
function touch(n) {
  ring.remove();
  const active = taps.find(([f]) => n >= f && n < f + 7.2);
  if (!active) return;
  const [f,id,x,y] = active, age = n - f;
  const d = (120 - 40 * clamp(age/4.5))/scale;
  Object.assign(ring.style, {
    left: x+"px", top: 54+y+"px", width: d+"px", height: d+"px",
    opacity: .6 * clamp((7.2-age)/2.7),
  });
  sel("#"+id+" .glass").append(ring);
}
function shop(n) {
  const push = (from,to,start) => {
    show(from, n < start+10.5);
    style(to, {display:n < start ? "none" : "block",
      transform:"translateX(" + 100*(1-ease(n,start,start+10.5)) + "%)"});
  };
  push("home","before",27);
  push("homeafter","after",555);
  show("plus1", n >= 585 && n < 603);
  show("plus2", n >= 603);
}
function product(n) {
  const current = editSteps.findLast(([at])=>n>=at)[1];
  for (const [,id] of editSteps) show(id, current === id);
  el("seller").classList.toggle("editing", n<381);
  const pos = {focused:44, one:52, twelve:61, discount:72}[current];
  style("caret", {display:pos && n<120 && ((n-99)%15 < 9 || n>=108) ? "block" : "none",
    left:(pos||0)+"px"});
  // The preview is a full-screen sheet. The form underneath is positioned at the dates on return.
  const progress = ease(n,120,132)-ease(n,258,270);
  style("preview", {display:progress ? "block":"none", transform:"translateY(" + (1-progress)*800 + "px)"});
}
function split(n) {
  show("b2", n<480);
  show("noCroissant2", n>=480 && n<489);
  show("slide", n>=480 && n<489);
  const shift = 1 - (1-clamp((n-480)/9))**2;
  style("croissantLayer2", {opacity:clamp(.22+shift),transform:"translateY(-" + (1-shift)*39 + "px)"});
  show("a2", n>=489);
  const t = ease(n,450,462);
  style("clock", {opacity:Math.min(ease(n,449,455),clamp((486-n)/6)),
    transform:"translate(-50%," + (1-t)*126 + "px) scale(" + (1+.15*t) + ")"});
}
function camera(n) {
  const zoom = (from,to)=>ease(n,from,from+15)-ease(n,to-15,to);
  const fruit = zoom(39,72), pastry = zoom(150,210), period = zoom(390,438);
  function place(id,visible,x,y,z) {
    style(id, {display:visible?"block":"none", transform:"translate("+x+"px,"+y+"px) scale("+z+")"});
  }
  place("opening", n<87, 50*fruit, -32*fruit-1900*ease(n,75,87), scale*(1+.6*fruit));
  place("seller", n>=75 && n<456, 198*pastry,
    1900*(1-ease(n,75,87))-1900*ease(n,444,456)-36*pastry-37*period, scale*(1+.6*(pastry+period)));
  const dx=pairScale*188+20, dy=-90+1730*(1-ease(n,444,456))-1730*ease(n,540,552);
  place("left",n>=444 && n<552,-dx,dy,pairScale);
  place("right",n>=444 && n<552,dx,dy,pairScale);
  place("order", n>=540 && n<636, 0, 1900*(1-ease(n,540,552))+1760*ease(n,624,636),scale);
}
function caption(n) {
  const dates = n>=390 && n<438, sale = n>=486 && n<534;
  if (!dates && !sale) return style("pa", {opacity:0});
  const start = dates ? 390 : 486;
  const r = sel(dates ? "#seller .screen" : "#right .screen").getBoundingClientRect();
  const k = r.width/(dates ? 390:350);
  const p = clamp((n-start+1)/7.5);
  sel("#pa span").textContent = dates ? "Сроки — ваши" : "Включилась сама";
  const width = el("pa").offsetWidth;
  const x = dates ? 540-width/2:1035-width, tip = r.left + k*(dates?141:90.5);
  el("pa").style.setProperty("--tip", tip-x+"px");
  style("pa", {left:x+"px",top:r.top+(dates?535:469)*k+33+"px",
    opacity:Math.min(p,clamp((start+48-n)/6)),transform:"scale("+(.92+.08*p)+")"});
}
function frame(n) {
  const final = n>=666, mid = 50+3.6*Math.sin(Math.PI*n/180);
  style("ground",{background:final?"linear-gradient(#ff004d,#ff7a1a)":
    "linear-gradient(#ff8fa3,#ffaa97 "+mid+"%,#ffc48a)"});
  show("scene", n<636);
  camera(n); shop(n); product(n); split(n); touch(n); caption(n);
  const exit = ease(n,657,663);
  style("title",{opacity:clamp((n-633.6)/9)*(1-exit),transform:"translateY("+(-60*exit)+"px)"});
  style("end",{opacity:+final});
  [...el("end").children].forEach((node,i)=>{
    node.style.opacity=+(n>=[666,672,690][i]);
    if (!i) node.style.transform="scale("+(.8+.2*ease(n,666,672))+")";
  });
}
