// One phone per scene. Screen coordinates are in CSS pixels, relative to the shop viewport.
const picture=(id,name=id,extension='webp')=>'<img id="'+id+'" alt="" src="assets/'+name+'.'+extension+'">';
const wrap=(id,html,kind="page")=>'<div id="'+id+'" class="'+kind+'">'+html+'</div>';
const screen=inside=>'<div class="screen">'+inside+'</div>';
const focus=id=>wrap(id,'','focus');
sel(".ok").innerHTML=path("M5 12l5 5 9-11",56).replace("1.9","2.8");
function setText(title,size,end) {
  sel('#title div').innerHTML=title;
  style('title',{fontSize:size+'px'});
  sel('#end span').textContent=end;
}
function move(n,id,y,k=1,x=0,visible=true) {
  style(id,{display:visible?'block':'none',transform:'translate('+x+'px,'+y+'px) scale('+(scale*k)+')'});
}
function press(n){
  ring.remove();
  const item=taps.find(([at])=>n>=at && n<at+7.2);
  if(!item)return;
  const [at,id,x,y]=item,age=n-at;
  const glass=sel('#'+id+' .glass'), size=glass.getBoundingClientRect().width/390;
  const d=(120-40*clamp(age/4.5))/size;
  Object.assign(ring.style,{width:d+'px',height:d+'px',left:x+'px',top:y+'px',opacity:.6*clamp((7.2-age)/2.7)});
  glass.append(ring);
}
function highlight(n,id,from,to){
  const p=clamp((n-from)/7)*clamp((to-n)/7);
  style(id,{opacity:p*(.85+.15*Math.sin((n-from)*Math.PI/23))});
}
function note(n,from,to,anchor,x,y,above,copy,center=540) {
  if(n<from||n>=to)return;
  const r=sel(anchor).getBoundingClientRect();
  const m=r.width/390;
  const p=clamp((n-from)/7.5);
  sel("#pa span").innerHTML=copy;
  el("pa").classList.toggle("above",above);
  const w=el("pa").offsetWidth, h=el("pa").offsetHeight;
  const left=Math.max(35,Math.min(center-w/2,1045-w)),tip=r.left+x*m-left;
  const top=r.top+y*m+(above?-h-32:32);
  el("pa").style.setProperty("--tip",tip+"px");
  style("pa",{opacity:Math.min(p,clamp((to-n)/6)),left:left+'px',top:top+'px',transform:'scale('+(.92+.08*p)+')'});
}
function slide(n,id,start) {
  style(id,{display:n<start?'none':'block',transform:'translateX('+100*(1-ease(n,start,start+10.5))+'%)'});
}
function frame(n) {
  const end=n>=last;
  const shift=50+3.8*Math.sin(n*Math.PI/180);
  style("ground",{background:end?"linear-gradient(#ff004d,#ff7a1a)":"linear-gradient("+tint[0]+","+tint[1]+" "+shift+"%,"+tint[2]+")"});
  const up=ease(n,55,65), blur=1-ease(n,57,70);
  style("title",{opacity:clamp((n-3.6)/9)*(1-up),transform:"translateY(calc(-50% - "+60*up+"px))"});
  style(first,{filter:blur?'blur('+blur*13+'px) brightness('+(1-.45*blur)+')':'none'});
  style("pa",{opacity:0});
  show("scene",!end);
  if(!end){sequence(n);press(n)}else ring.remove();
  style("end",{opacity:+end});
  [...el("end").children].forEach((node,i)=>{
    node.style.opacity=+(n>=last+[0,6,15,24][i]);
    if(!i)node.style.transform="scale("+(.8+.2*ease(n,last,last+6))+")";
  });
}
