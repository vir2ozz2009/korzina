const image = (name) => '<img alt="" id="' + name + '" src="assets/' + name + '.webp">';
const sequence = (prefix, count) => Array.from({length: count}, (_,i) => prefix+i);
const shots = [
  ...sequence("bal",19), "off", ...sequence("sw",3), ...sequence("cart",13),
  "start","rate","scrolled","limit","saved"
];
phone("device",'<div id="viewport">'+shots.map(image).join("")+'<div id="scroll">'+image("high")+'</div></div>');
sel(".ok").innerHTML=path("M5 12l5 5 9-11",56).replace("1.9","2.8");
sel(".glass").append(ring);
const taps=[[102,338,389],[234,49,219],[390,54,201],[432,195,662]];
const ramp=(n,a,b)=>clamp((n-a)/(b-a));
function shot(n){
  if(n<87) return "bal"+(Math.min(9,Math.max(0,n-8))+Math.min(9,Math.max(0,n-35)));
  if(n<105)return "off";
  if(n<108)return "sw"+(n-105);
  if(n<222)return "cart"+Math.min(12,n-108);
  if(n<237)return "start";
  if(n<387)return "rate";
  if(n<393)return "scrolled";
  if(n<435)return "limit";
  return "saved";
}
function camera(n){
  const zoom=(from,to)=>ease(n,from,from+15)-ease(n,to-15,to);
  const balance=zoom(42,72), pay=zoom(126,192), rate=zoom(270,342), limit=zoom(450,552);
  const mag=scale*(1+.6*(balance+pay+rate+limit));
  const shift=465*balance-478*pay+288*rate+322*limit;
  let y = n < 0 ? 1790*(1-ease(n,-12,0)) : 0;
  for (const start of [75,210]){
    if(n>=start && n<start+12)y=-2000*ease(n,start,start+12);
    if(n>=start+12 && n<start+24)y=1790*(1-ease(n,start+12,start+24));
  }
  y+=1790*ease(n,558,570);
  style("device",{transform:"translateY("+(shift+y)+"px) scale("+mag+")"});
}
function touch(n){
  const cue=taps.find(([at])=>n>=at && n<at+7.2);
  show("ring",!!cue);
  if(!cue)return;
  const [at,x,y]=cue;
  const d=(120-40*clamp((n-at)/4.5))/scale;
  Object.assign(ring.style,{left:x+"px",top:(52+y)+"px",width:d+"px",height:d+"px",
    opacity:.6*clamp((at+7.2-n)/2.7)});
}
function caption(n){
  const rate=n>=270 && n<342, limit=n>=450 && n<552;
  const b=el("pa");
  if(!rate&&!limit){b.style.opacity=0;return}
  sel("#pa span").textContent=rate?"Начисление — ваше":"Списание — тоже";
  const box=el("viewport").getBoundingClientRect();
  const f=box.width/390;
  const rightEdge=box.left+f*(rate?54:64), centerY=box.top+f*(rate?219:201);
  const start=rate?270:450, end=rate?342:552;
  const appear=ramp(n,start,start+7.5);
  style("pa",{left:(rightEdge+34)+"px",top:(centerY-b.offsetHeight/2)+"px",
    transform:"scale("+(.92+.08*appear)+")",opacity:Math.min(appear,1-ramp(n,end-6,end))});
}
// Keep the original timeline relative to the first frame of the balance.
const introFrames = 66;
function intro(k) {
  const lift = ease(k, 50, 60), reveal = ease(k, 0, 10);
  show("intro", k < 60);
  style("intro", {opacity: 1-lift, transform: "translateY("+(-115*lift)+"px)"});
  style("introMark", {transform: "scale("+(.84+.16*reveal)+")"});
  style("loop", {strokeDashoffset: 27*(1-reveal)});
  style("coin", {transformOrigin: "15.5px 16.5px", transform: "scale("+(.68+.32*reveal)+")"});
  const subtitle = ramp(k, 2, 10);
  Object.assign(sel("#introCopy span").style, {opacity: .86+.14*subtitle, transform: "translateY("+(18*(1-subtitle))+"px)"});
  Object.assign(sel("#introCopy strong").style, {opacity: .86+.14*reveal, transform: "translateY("+(14*(1-reveal))+"px)"});
}
function frame(k){
  const n = k - introFrames;
  intro(k);
  const phase = 50+3.6*Math.sin(Math.PI*(Math.min(n,606)-606)/180);
  style("ground",{background:"linear-gradient(180deg,#ff004d,#ff3d34 "+phase+"%,#ff7a1a)"});
  show("device",n>=-12 && n<570);
  if(n<570){
    const id=shot(n);
    shots.forEach(key=>show(key,key===id));
    show("scroll",n>=366 && n<387);
    style("high",{transform:"translateY("+(-72-99*ease(n,366,387))+"px)"});
    camera(n);
  }
  touch(n);
  caption(n);
  const up=ramp(n,597,603);
  style("title",{opacity:Math.min(ramp(n,573.6,582.6),1-up),
    transform:"translateY(calc(-50% - "+60*up+"px))"});
  style("end",{opacity:+(n>=606)});
  [...el("end").children].forEach((o,i)=>{
    o.style.opacity=+(n>=[606,612,630][i]);
    if(i===0)o.style.transform="scale("+(.8+.2*ease(n,606,612))+")";
  });
}
