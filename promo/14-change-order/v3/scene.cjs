// Series 14, cut 3. All artwork references come from the local first-cut source pack.
// The scene clock is 30 frames per second. The two orders start with the same 619 ₽ paid.
module.exports = (pictures) => {
let assets='',defs='',idx=0;
const uid=()=>'g'+(++idx);
const text=(x,y,s,size,weight=600,fill='#232025',anchor='start',wide=0)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'" fill="'+fill+'" text-anchor="'+anchor+'" letter-spacing="'+(-size*.026).toFixed(2)+'" '+(wide?'textLength="'+wide+'" lengthAdjust="spacingAndGlyphs"':'')+'>'+s+'</text>';
const art=(x,y,w,h,r,c,attr='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'" '+attr+'/>';
const circle=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
const g=(inside,extra='')=>'<g '+extra+'>'+inside+'</g>';
const shift=(x,y,inside)=>g(inside,'transform="translate('+x+' '+y+')"');
const zoom=(z,inside)=>g(inside,'transform="scale('+z+')"');
const clip=(x,y,w,h,r,inside)=>{const id=uid();defs+='<clipPath id="'+id+'">'+art(x,y,w,h,r,'white')+'</clipPath>';return g(inside,'clip-path="url(#'+id+')"')};
const sizes={order:[672,1337],editRows:[672,1065],pick:[672,1337],goods:[623,204],tabbar:[672,139],header:[672,94],composer:[672,117],logo:[260,260]};
// Crop the first edit's original UI assets locally. No frames are taken from a video.
const regions={
  order:['order',0,0,672,1337], pick:['catalog',0,0,672,1337],
  editRows:['added',0,0,672,1337], goods:['seller',25,211,672,1337],
  tabbar:['seller',0,1191,672,1337], header:['inbox',0,84,672,1455],
  composer:['inbox',0,1308,672,1455], logo:['logo',12,12,284,284]
};
for(const [src,uri] of Object.entries(pictures)){
  const entry=Object.values(regions).find(v=>v[0]===src);
  if(!entry)continue;
  assets+='<image id="src-'+src+'" width="'+entry[3]+'" height="'+entry[4]+'" preserveAspectRatio="none" xlink:href="'+uri+'"/>';
}
for(const [key,[src,x,y]] of Object.entries(regions)){
  const [w,h]=sizes[key];
  assets+=g(clip(0,0,w,h,0,shift(-x,-y,'<use xlink:href="#src-'+src+'"/>')),'id="img-'+key+'"');
}
const img=(key,x=0,y=0,w=390)=>shift(x,y,zoom((w/sizes[key][0]).toFixed(6),'<use xlink:href="#img-'+key+'"/>'));
const crop=(key,sx,sy,sw,sh,x,y,w,h,r=0)=>clip(x,y,w,h,r,shift(x,y,g(img(key,-sx,-sy,sizes[key][0]),'transform="scale('+(w/sw).toFixed(6)+' '+(h/sh).toFixed(6)+')"')));
const anim=(field,keys,mode='linear')=>{
 let a=keys.map(([f,v])=>[f,v]);if(a[0][0]!==0)a.unshift([0,a[0][1]]);if(a.at(-1)[0]!==1200)a.push([1200,a.at(-1)[1]]);
 const t=['translate','scale'].includes(field);
 const name=t?'animateTransform attributeName="transform" type="'+field+'"':'animate attributeName="'+field+'"';
 if(a.some(([f,v],i)=>i>0&&f<=a[i-1][0]))throw Error('Keyframe misorder '+JSON.stringify(keys));
 return '<'+name+' dur="40s" repeatCount="indefinite" calcMode="'+mode+'" keyTimes="'+a.map(([f])=>+(f/1200).toFixed(8)).join(';')+'" values="'+a.map(([,v])=>v).join(';')+'"'+(mode==='spline'?' keySplines="'+a.slice(1).map(()=>'.65 0 .35 1').join(';')+'"':'')+'/>';
};
const motion=(keys,body)=>g(anim('translate',keys,'spline')+body);
const scaleAt=(x,y,keys,body)=>shift(x,y,g(anim('scale',keys,'spline')+shift(-x,-y,body)));
const show=(a,b,body)=>g(anim('opacity',a===0?[[0,1],[b,0]]:[[0,0],[a,1],[b,0]],'discrete')+body);
const fade=(a,b,body,d=7)=>g(anim('opacity',[[a,0],[a+d,1],[b-d,1],[b,0]])+body);
const enter=(f,body,dy=52)=>g(anim('opacity',[[f,0],[f+9,1]])+motion([[f,'0 '+dy],[f+12,'0 0']],body));
const stroke=(x,y,w,h,r=25,color='#ff335f',size=2.5)=>art(x,y,w,h,r,'none','stroke="'+color+'" stroke-width="'+size+'"');
const highlight=(a,b,x,y,w,h,r=25)=>fade(a,b,stroke(x,y,w,h,r,'white',6)+stroke(x,y,w,h,r),5);
const shine=(a,b,x,y,w,h)=>fade(a,b,art(x,y,w,h,7,'#ffdc6b','opacity=".21"')+stroke(x,y,w,h,7,'#f3aa37',1.6),6);
const tap=(f,x,y,r=35)=>show(f,f+8,shift(x,y,g(anim('opacity',[[f,.78],[f+4.5,.68],[f+8,0]])+'<circle r="'+r+'" stroke="white" stroke-width="5" fill="#fff" fill-opacity=".14" filter="url(#light)">'+anim('r',[[f,r],[f+4.5,r*2/3]])+'</circle>')));
const pill=(a,b,x,y,w,lines,tip=0)=>{
 const h=lines.length===1?58:83;
 return fade(a,b,shift(x,y,scaleAt(0,0,[[a,.92],[a+8,1]],g(art(-w/2,-h-10,w,h,16,'#201e23')+'<path d="M'+(tip-10)+' -11 l10 11 10 -11 Z" fill="#201e23"/>'+circle(-w/2+29,-10-h/2,17,'#ff335f')+shift(-w/2+29,-10-h/2,'<path d="M-7 0l5 5 10-11" fill="none" stroke="white" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/>')+lines.map((s,i)=>text(-w/2+56,-10-h/2+8+(i-(lines.length-1)/2)*25,s,21,700,'white')).join(''),'filter="url(#light)"'))));
};
const introCard=(f,y,plus)=>{
 const photo=plus?crop('pick',373,350,250,209,30,23,211,180,32):crop('editRows',50,578,132,132,45,23,180,180,32);
 const glyph=circle(819,113,50,plus?'#058560':'#ff335f')+art(793,108,52,10,5,'white')+(plus?art(814,87,10,52,5,'white'):'');
 return enter(f,shift(82,y,art(0,0,916,226,50,'white','filter="url(#shade)"')+photo+text(270,104,plus?'Добавить товар':'Убрать товар',54,720,'#231722','start',plus?432:357)+text(270,162,plus?'Круассан · 160 ₽':'Творог · 210 ₽',40,500,'#72616c')+glyph));
};
let intro=show(0,105,g(anim('opacity',[[92,1],[105,0]])+motion([[92,'0 0'],[105,'0 -165']],text(540,634,'Покупатель сам',106,790,'#37192c','middle',844)+text(540,749,'меняет заказ',108,790,'#fff','middle',775)+introCard(4,842,true)+introCard(16,1104,false))));
const status=text(50,30,'9:41',16,700,'#111')+art(139,10,112,32,17,'#070608')+circle(231,26,5,'#14131f')+
 '<path fill="#121212" d="M274 30h3v-5h-3zM279 30h3v-8h-3zM284 30h3V20h-3zM289 30h3V17h-3z"/><path d="M299 21q9-8 18 0M302 24q6-5 12 0M305 27q3-3 6 0" stroke="#151515" stroke-width="2.6" fill="none"/>'+circle(308,30,1.4,'#151515')+stroke(324,18,25,12,4,'#111',1.1)+art(326,20,21,8,2,'#131313')+art(350,22,2,4,1,'#212121')+art(130,833,130,5,3,'#141416');
const phone=body=>art(-13,-13,416,870,70,'url(#shell)','filter="url(#phoneShadow)"')+stroke(-12,-12,414,868,69,'#7b7167',1)+art(-9,-9,408,862,67,'#080809')+clip(0,0,390,844,58,art(0,0,390,844,0,'#f3f3f3')+body+status);
const camera=(ys,zs,body)=>shift(540,1050,motion(ys,g(anim('scale',zs,'spline')+zoom(1500/870,shift(-195,-422,phone(body))))));
const sheet=(a,b,body)=>show(a,b,motion([[a,'390 0'],[a+10.5,'0 0']],body));
const bg=art(0,0,390,844,0,'#f3f3f3')+art(0,0,390,50,0,'white');
const white='#fff',ink='#202024',gray='#73737a',pink='#ff2855';
const cta=(s,y=754)=>art(12,y,366,60,30,pink)+text(195,y+35,s,15,650,white,'middle');
const order=(second)=>bg+img('order',0,50)+art(164,618,197,43,8,white)+text(350,648,'Перевод · оплачено',14,500,gray,'end')+
 (second?art(47,60,202,22,0,white)+text(52,78,'Заказ №1043',17,680):'');
const editorHead=(second)=>crop('editRows',0,0,672,171,0,50,390,99)+(second?art(0,106,300,40,0,'#f3f3f3')+text(12,133,'Заказ №1043',14,460,gray):'');
const editorItems=(count)=>crop('editRows',0,169,672,(count===4?847:count===3?555:363),0,148,390,(count===4?492:count===3?322:211));
const totals=(y,total,diff=0)=>{
 let p=art(12,y,366,diff?138:111,23,'#fff')+text(28,y+31,'Доставка',14,450)+text(362,y+31,'Бесплатно',14,450,ink,'end');
 for(const [i,k,num]of [[0,'Сумма заказа',total],[1,'Оплачено',619],[2,diff<0?'К возврату':'К доплате',Math.abs(diff)]]){
  if(i===2&&!diff)continue;
  const size=i===0?18:i===1?14:16,weight=i===1?460:660,c=i===2?'#ed194c':ink;
  p+=text(28,y+64+i*28,k,size,weight,c)+text(362,y+64+i*28,num+' ₽',size,weight,c,'end');
 }
 return p
};
const plusRow=(y)=>art(12,y-4,366,66,0,white)+art(12,y+8,366,52,22,white)+art(28,y,334,44,22,'#f3f3f3')+text(195,y+27,'＋  Добавить товары',15,625,ink,'middle');
const baseEdit=(second)=>bg+editorHead(second)+editorItems(3)+plusRow(472)+totals(544,619)+art(12,754,366,60,30,'#f8a4b7')+text(195,789,'Сохранить изменения',15,650,white,'middle');
const picker=bg+img('pick',0,50)+highlight(217,238,324,357,48,48)+show(238,280,art(258,359,112,44,22,pink)+text(280,387,'−',20,600,white,'middle')+text(314,387,'1',19,600,white,'middle')+text(348,387,'+',20,600,white,'middle')+art(0,735,390,109,0,white)+cta('К составу заказа · +1'));
const added=bg+clip(0,106,390,638,0,motion([[298,'0 0'],[316,'0 -104']],editorItems(4)+g(anim('opacity',[[315,1],[324,0],[371,0],[379,1]])+text(195,667,'Новые товары — по текущей цене, без скидок и баллов',13,480,gray,'middle',356))+totals(684,779,160)))+crop('editRows',0,0,672,96,0,50,390,56)+show(268,298,crop('editRows',0,96,672,74,0,106,390,43))+cta('Сохранить · доплатить 160 ₽')+shine(323,379,20,676,350,32)+pill(318,377,195,575,290,['Сумма пересчитана','автоматически']);
const editRemove=bg+editorHead(true)+editorItems(3)+motion([[687,'0 0'],[696,'0 -111']],art(0,470,390,467,0,'#f3f3f3')+plusRow(472)+show(637,695,totals(544,619))+show(695,786,totals(544,409,-210)))+
 show(637,695,art(12,754,366,60,30,'#f8a4b7')+text(195,789,'Сохранить изменения',15,650,white,'middle'))+show(695,786,cta('Сохранить · вернём 210 ₽'))+shine(702,766,20,529,350,32)+
 highlight(647,688,116,432,44,44);
// savedCompositionSheet opens one of these two sheets on return from the editor.
// No user tap, simulated money transfer, receipt or bank account is needed.
const marker=(a,b,x,y,w,h)=>fade(a,b,
 '<rect x="'+x+'" y="'+y+'" width="0" height="'+h+'" rx="7" fill="#ffe27a">'+
 anim('width',[[a,0],[a+11,w]],'spline')+'</rect>',5);
const outline=(d,w=2,color=ink)=>'<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
function afterSave(refund){
 const f=refund?772:386,end=refund?861:474;
 const heading=refund?'Реквизиты для возврата':'Доплата';
 const orderScene=bg+crop('order',0,0,672,292,0,50,390,169.46)+
  art(45,58,217,24,0,white)+text(52,78,refund?'Заказ №1043':'Заказ №1042',17,680)+
  art(0,218,390,626,0,'#f3f3f3')+art(12,226,366,108,21,white)+
  text(28,260,refund?'К возврату 210 ₽':'К оплате 160 ₽',20,690)+
  text(28,289,refund?'Указать реквизиты':'Подтверждено 619 ₽',16,510,gray);
 const top=refund?432:478;
 const head=art(0,top,390,844-top+45,27,white,'filter="url(#light)"')+
   (!refund?art(175,top+12,40,4,2,'#d9d9de')+shift(45,top+43,outline('M0 0H-19m8-8-8 8 8 8')):'')+
   (refund?marker(f+15,end-10,14,top+17,256,34):'')+
   text(refund?21:65,top+(refund?41:50),heading,19,680)+
   shift(350,top+(refund?34:43),outline('M-7-7L7 7M7-7L-7 7'));
 const pay=art(20,555,350,73,14,'#f2f2f4')+text(33,576,'Сумма',13,500,gray)+
   marker(f+16,end-12,28,581,89,36)+text(35,608,'160 ₽',24,710)+
   stroke(321,586,15,17,3,ink,1.8)+outline('M317 598h-1q-3 0-3-3v-13q0-4 4-4h9q3 0 3 4',1.8)+
   text(22,661,'Перевод',17,520)+cta('Прикрепить чек',683)+
   art(12,753,366,57,29,'#f1f1f3')+text(195,788,'К заказу',16,640,ink,'middle');
 const details=text(20,514,'Реквизиты',15,600)+art(20,528,350,87,13,'#f4f4f6')+
   stroke(20,528,350,87,13,'#d9d9df',1.2)+text(20,651,'Добавить фото QR',16,530)+
   art(20,665,142,40,11,'#eeeef0')+text(91,691,'Выбрать файл',14,550,ink,'middle')+
   text(175,691,'Файл не выбран',14,460,gray)+cta('Отправить',745);
 return show(f,end,orderScene+
  g(anim('opacity',[[f,0],[f+11,.48]])+art(0,0,390,844,0,'#17151c'))+
  (refund?fade(f+10,end-14,art(12,226,366,86,20,white)+text(28,260,'К возврату 210 ₽',21,700,'#c31745')+text(28,289,'Указать реквизиты',15,520,gray)):'')+
  motion([[f,'0 430'],[f+12,'0 0']],head+(refund?details:pay))+
  pill(f+10,end-15,195,top-7,316,['Korzina сама запросит',refund?'реквизиты':'доплату']));
}
const buyerOne=show(94,158,order(false)+highlight(115,147,9,758,372,60))+
 sheet(147,203,baseEdit(false)+highlight(162,192,25,469,340,50))+
 show(268,386,added)+show(192,279,motion([[192,'390 0'],[203,'0 0'],[268,'0 0'],[279,'390 0']],picker))+
 tap(144,195,788)+tap(189,195,494)+tap(235,348,381,26)+tap(265,195,784)+tap(379,195,784,24)+afterSave(false);
const buyerTwo=show(570,637,order(true)+highlight(598,626,9,758,372,60)+shine(581,616,45,57,138,30))+
 sheet(626,772,editRemove)+tap(623,195,788)+tap(684,138,454,25)+tap(765,195,784,24)+afterSave(true);
const b1=show(94,474,camera([[94,'0 1960'],[108,'0 0'],[205,'0 0'],[218,'-75 63'],[249,'-75 63'],[262,'0 0'],[279,'0 0'],[294,'0 -270'],[298,'0 -270'],[320,'0 -485'],[371,'0 -485'],[386,'0 0'],[402,'0 -328'],[446,'0 -328'],[460,'0 0'],[462,'0 0'],[474,'0 -1960']],[[205,1],[218,1.33],[249,1.33],[262,1],[279,1],[294,1.47],[371,1.47],[386,1],[402,1.47],[446,1.47],[460,1]],buyerOne));
const b2=show(570,861,camera([[570,'0 1960'],[582,'0 0'],[637,'0 0'],[652,'0 -110'],[687,'0 -110'],[706,'0 -299'],[758,'0 -299'],[772,'0 0'],[788,'0 -320'],[834,'0 -320'],[848,'0 0'],[849,'0 0'],[861,'0 -1960']],[[637,1],[652,1.46],[758,1.46],[772,1],[788,1.47],[834,1.47],[848,1]],buyerTwo));
function notification(first) {
 const f=first?479:865;
 let message=art(13,405,362,275,20,'#fff','filter="url(#light)"')+
 text(28,438,'Лавка у Марины',19,540)+text(28,463,first?'Заказ №1042':'Заказ №1043',19,530)+
 text(28,500,'Покупатель изменил заказ',23,720,ink,'start',309)+text(28,532,(first?'779':'409')+' ₽ · Оплата подтверждена',19,520)+
 text(28,559,'Сегодня, 19 декабря ·',19,460)+text(28,584,'12:00–14:00 · Доставка',19,460)+
 art(22,594,first?238:252,35,7,'#ffe27a','opacity=".94"').replace('/>','>'+anim('width',[[f+14,0],[f+25,first?238:252]],'spline')+'</rect>')+
 text(28,620,first?'К доплате · 160 ₽':'К возврату · 210 ₽',23,740)+text(28,657,'ул. Садовая, 12',19,470)+text(359,662,'9:41',13,440,gray,'end')+
 art(13,684,362,50,10,'#436f65')+text(194,715,'Открыть',17,670,white,'middle')+text(361,700,'↗',13,580,white,'end');
 return art(0,0,390,844,0,'url(#chat)')+art(0,0,390,61,0,'#f4fcff')+img('header',0,49)+art(0,760,390,84,0,'#ecf6f2')+img('composer',0,758)+enter(f,message,23);
}
const sellerHeader=art(0,0,390,106,0,'white')+text(17,86,'‹',33,440)+text(52,85,'Заказ №1043',18,690)+text(361,84,'···',23,680,ink,'middle');
const sellerOther=art(12,118,366,160,21,'#fff')+text(28,158,'Собирается',22,690,'#925312')+text(28,191,'Сегодня к 12:00 · доставка',15,500)+text(28,217,'Изменён покупателем · 09:41',14,540,pink)+
 Array.from({length:5},(_,i)=>art(28+i*67,235,63,6,3,['#3675f3','#ed952c','#eaeaea','#eaeaea','#eaeaea'][i])+text(59+i*67,260,['Новый','Сборка','Готов','В пути','Выдан'][i],11,500,gray,'middle')).join('')+
 art(12,493,366,72,19,white)+circle(49,529,20,'#8862ed')+text(49,535,'А',16,610,white,'middle')+text(83,534,'Анна',16,640)+
 art(12,577,366,130,22,white)+text(28,611,'ул. Садовая, 12',16,640)+text(28,644,'Сегодня, 12:00–14:00',15,470)+text(28,682,'Изменить время',15,650,pink);
const sellerSummary=art(12,290,366,191,22,white)+art(28,306,3,159,2,pink)+text(44,325,'Изменён покупателем',18,670)+text(44,351,'19 декабря, 09:41',14,470,gray)+marker(986,1035,38,355,229,30)+text(44,377,'− 1 × Творог 5% · 300 г',15,510)+
 text(44,404,'Сумма заказа',18,660)+text(360,404,'409 ₽',18,660,ink,'end')+text(44,431,'Оплачено',15,480)+text(360,431,'619 ₽',15,480,ink,'end')+marker(1027,1099,38,437,330,32)+text(44,458,'К возврату',17,730,'#b4193f')+text(360,458,'210 ₽',17,730,'#b4193f','end');
// The order stays on the last change. Dim surrounding controls, then move
// emphasis from the removed line to the refund and the seller's footer.
const dim=fade(977,1098,art(0,0,390,844,0,'#19141d','opacity=".51"'),10);
const seller=bg+sellerHeader+sellerOther+art(0,572,390,272,0,'white')+
 art(16,670,358,48,24,pink)+text(195,700,'Сборка завершена',16,660,white,'middle')+
 art(0,742,390,102,0,'#f3f3f3')+img('tabbar',0,749)+dim+
 sellerSummary+g(anim('opacity',[[978,1],[988,.32],[1028,.32],[1040,1]])+
 art(16,583,358,81,21,white)+stroke(16,583,358,81,21,'#e5e5e5',1)+
 marker(1042,1099,26,620,190,30)+text(32,612,'Итог: 619 ₽ → 409 ₽',17,680)+text(32,642,'Вы вернёте 210 ₽',17,680));
const n1=show(462,582,camera([[462,'0 1960'],[474,'0 0'],[480,'0 0'],[494,'0 -431'],[556,'0 -431'],[570,'0 0'],[582,'0 -1960']],[[480,1],[494,1.51],[556,1.51],[570,1]],notification(true)));
const n2=show(849,1110,camera([[849,'0 1960'],[861,'0 0'],[866,'0 0'],[880,'0 -431'],[945,'0 -431'],[959,'0 0'],[974,'0 0'],[989,'0 80'],[1022,'0 80'],[1039,'0 -217'],[1084,'0 -217'],[1098,'0 0'],[1110,'0 1960']],[[866,1],[880,1.51],[945,1.51],[959,1],[974,1],[989,1.57],[1084,1.57],[1098,1]],show(849,974,notification(false))+sheet(963,1110,seller)+tap(960,194,709)));
const ending=show(1110,1200,art(0,0,1080,1920,0,'url(#brand)')+scaleAt(540,630,[[1110,.8],[1116,1]],clip(410,500,260,260,130,img('logo',410,500,260)))+enter(1116,text(540,922,'Korzina',136,750,'#fff','middle',466),12)+enter(1125,text(540,1028,'Бот сообщит продавцу',56,620,'#fff','middle')+text(540,1095,'о доплате или возврате',56,620,'#fff','middle'),12)+enter(1134,art(194,1190,692,144,72,'white')+text(540,1281,'Попробовать кабинет',50,670,'#ee174b','middle',548),11));
const grad=(id,c,d,x=0)=>'<linearGradient id="'+id+'" x1="0" y1="0" x2="'+x+'" y2="1"><stop stop-color="'+c+'"/><stop offset="1" stop-color="'+d+'"/></linearGradient>';
const shadow=(id,dy,std,o)=>'<filter id="'+id+'" x="-50%" y="-50%" width="200%" height="220%" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="'+dy+'" stdDeviation="'+std+'" flood-color="#49112c" flood-opacity="'+o+'"/></filter>';
let sky='<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#ff8fa3"/><stop offset=".5" stop-color="#ffaa97"><animate attributeName="offset" values=".5;.54;.5;.46;.5" dur="12s" repeatCount="indefinite"/></stop><stop offset="1" stop-color="#ffc48a"/></linearGradient>';
return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="1920" viewBox="0 0 1080 1920" font-family="Inter,Arial,DejaVu Sans,sans-serif"><title>Покупатель сам меняет заказ · Korzina</title><defs>'+assets+defs+sky+grad('chat','#99d3c9','#f1edba',1)+grad('shell','#f8e9d6','#736a60',.7)+grad('brand','#ff004d','#ff7a1a')+shadow('shade',16,23,.14)+shadow('phoneShadow',17,26,.28)+shadow('light',4,6,.20)+'</defs>'+art(0,0,1080,1920,0,'url(#sky)')+intro+b1+n1+b2+n2+ending+'</svg>';
};
