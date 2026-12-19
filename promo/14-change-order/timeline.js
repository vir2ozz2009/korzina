// All times below are frame numbers at 30 fps. Product images are 3x captures.
const buyer = ["order", "edit", "catalog", "chosen", "added", "changed", "saving", "saved"];
const shop = ["inbox","telegram", "seller"];
const screens = buyer.concat(shop);
const screen = (id, src = id) =>
  '<div class="shot" id="' + id + '"><img src="assets/' + src + '.webp" alt=""></div>';
phone("buyer", buyer.map((s) => screen(s)).join("") + screen("press","order") + screen("tail","changed"));
phone("merchant", shop.map((s) => screen(s)).join(""));
sel(".ok").innerHTML = path("M5 12l5 5 9-11",56).replace("1.9","2.8");
const taps = [
  [30,195,738],
  [84,195,444],
  [120,348,331],
  [228,138,404],
  [270,195,734],
  [366,194,709],
];
function touches(n) {
  ring.remove();
  const tap = taps.find(([f]) => n >= f && n - f < 7.2);
  if (!tap) return;
  const [f,x,y] = tap, t = n-f;
  const d = (120-40*clamp(t/4.5))/scale;
  Object.assign(ring.style,{
    top: (y+(f===366 ? 0 : 50))+"px",left:x+"px",
    width:d+"px",height:d+"px",opacity:.6*clamp((7.2-t)/2.7)
  });
  sel(f===366 ? "#merchant .glass" : "#buyer .glass").append(ring);
}
function push(n,from,to,t,back=false) {
  const p=ease(n,t,t+10.5);
  style(from,{display:"block",zIndex:back?2:1,transform:back?"translateX("+100*p+"%)":"none"});
  style(to,{display:"block",zIndex:back?1:2,transform:back?"none":"translateX("+100*(1-p)+"%)"});
}
function shot(n) {
  for (const s of [...screens,"press","tail"]) {
    style(s,{display:"none",transform:"none",clipPath:"none",zIndex:1});
  }
  if (n<60) {
    show("order",true);
    // The product gives press feedback before opening the editor.
    if(n>=33 && n<43) {
      const a = ease(n,32,36)-ease(n,37,43);
      style("press",{
        display:"block",zIndex:2,clipPath:"inset(762px 12px 30px 12px round 30px)",
        filter:"brightness("+(1-.05*a)+")"
      });
    }
  } else if(n<71) push(n,"order","edit",60);
  else if(n<87) show("edit",true);
  else if(n<98) push(n,"edit","catalog",87);
  else if(n<123) show("catalog",true);
  else if(n<150) show("chosen",true);
  else if(n<161) push(n,"chosen","added",150,true);
  else if(n<231) show("added",true);
  else if(n<240) {
    // Collapse only the 111 px curd row. The chrome and save control stay pinned.
    const shift=111*(1-ease(n,231,240));
    show("added",true);
    style("added",{clipPath:"inset(0 0 "+(844-373-shift)+"px)"});
    style("tail",{display:"block",clipPath:"inset(373px 0 "+(844-746+shift)+"px)",
      transform:"translateY("+shift+"px)"});
    style("changed",{display:"block",clipPath:"inset(746px 0 0)",zIndex:2});
  } else if(n<273) show("changed",true);
  else if(n<280) show("saving",true);
  else if(n<291) push(n,"saving","saved",280,true);
  else if(n<342) show("saved",true);
  if(n>=330 && n<342) show("inbox",true);
  else if(n>=342 && n<369) show("telegram",true);
  else if(n>=369 && n<380) push(n,"telegram","seller",369);
  else if(n>=380) show("seller",true);
  touches(n);
}
function camera(n) {
  const move=(start,stop)=>ease(n,start,start+15)-ease(n,stop-15,stop);
  const item=move(162,204),sum=move(282,324),goods=move(390,480);
  const change=ease(n,330,342);
  function position(s,visible,y,z) {
    style(s,{display:visible?"block":"none",
      transform:"translateY("+y+"px) scale("+(scale*(1+.6*z))+")"});
  }
  position("buyer",n<342,-296*item-480*sum-1960*change,item+sum);
  position("merchant",n>=330 && n<516,1960*(1-change)+440*goods+1770*ease(n,504,516),goods);
}
const hints=[
  [240,282,"Можно и убрать","#buyer",317,608],
  [390,480,"Вы видите сразу","#merchant",129,298],
];
function caption(n) {
  const hint=hints.find(([start,end])=>n>=start && n<end);
  if(!hint) return style("pa",{opacity:0});
  const [start,end,label,id,x,y]=hint, r=sel(id+" .glass").getBoundingClientRect();
  sel("#pa span").textContent=label;
  const k=r.width/390, a=clamp((n-start)/7.5);
  el("pa").style.setProperty("--tip",r.left+x*k-540+el("pa").offsetWidth/2+"px");
  style("pa",{top:r.top+(y+50)*k+31+"px",opacity:Math.min(a,clamp((end-n)/6)),
    transform:"translateX(-50%) scale("+(.92+.08*a)+")"});
}
function frame(n) {
  const final=n>=546, phase=50+3.6*Math.sin(Math.PI*n/180);
  style("ground",{background:final?"linear-gradient(#ff004d,#ff7a1a)":
    "linear-gradient(#ff8fa3,#ffaa97 "+phase+"%,#ffc48a)"});
  show("scene",n<516);
  camera(n);
  shot(n);
  caption(n);
  const exit=ease(n,537,543);
  style("title",{opacity:clamp((n-513.6)/9)*(1-exit),transform:"translateY("+(-60*exit)+"px)"});
  style("end",{opacity:+final});
  [...el("end").children].forEach((node,i)=>{
    node.style.opacity=+(n>=[546,552,570][i]);
    if(!i) node.style.transform="scale("+(.8+.2*ease(n,546,552))+")";
  });
}
