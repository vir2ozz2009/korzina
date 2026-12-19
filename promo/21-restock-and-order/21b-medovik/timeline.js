// One fixed device. The buyer page is on the left, the seller page on the right.
const first='phone',last=1518,tint=['#ff8fa3','#ffa88a','#ffc48a'];
setText('Товары на заказ —<span>это просто</span>',99,'На заказ — это просто');
const question='Шоколадный с вишней, 2 кг. К субботе. Надпись «С днём рождения!»';
const changes=[[209,235],[401,427],[804,830],[1171,1197]];
const taps=[
  [309,195,650],[368,338,327],[389,195,732],
  [497,133,732],[674,195,642],[737,195,714],
  [875,80,198],[951,348,364],[1012,195,650],[1132,195,714],
  [1317,167,520],[1363,167,520],[1430,195,726]
].map(([t,x,y])=>[t,'phone',x,y+54]);
const buyer=picture('cake')+focus('hotExample')+focus('hotChoice')+focus('hotCake')+
  wrap('dimCake','','cover')+wrap('requestSheet',picture('request')+picture('typed')+'<div id="write"></div>'+focus('hotAttach'),'drawer')+
  picture('attached')+focus('hotSend')+picture('buyer1')+
  wrap('newCard',picture('buyerPrice')+picture('buyerCart')+focus('hotBuy'))+picture('cart')+picture('done');
const seller=picture('catalog')+focus('hotAdd')+
  wrap('editor',picture('draft','draft','png')+picture('enabled','enabled','png')+focus('hotSwitch')+focus('hotSave'))+
  wrap('conversation',picture('seller1')+focus('hotRef')+focus('hotPrice')+
    wrap('dimSample','','cover')+wrap('sampleSheet',picture('sample'),'drawer')+
    wrap('dimQuote','','cover')+wrap('quoteSheet',['quote','quote2','quote24','quote240','quote2400'].map(id=>picture(id)).join('')+focus('hotQuote'),'drawer')+picture('sellerPrice'));
phone('phone',screen(wrap('shop',buyer)+wrap('work',seller)));
const bag=path('M4 7h16l1 14H3L4 7zm4 0V5a4 4 0 0 1 8 0v2m-8 4a4 4 0 0 0 8 0',47);
const shop=path('M4 11v10h16V11M2 8l2-5h16l2 5a3.33 3.33 0 0 1-6.66 0 3.34 3.34 0 0 1-6.68 0 3.33 3.33 0 0 1-6.66 0zm7 13v-6h6v6',47);
const labels='<div class="buyerLabel">'+bag+'Покупатель</div><div class="sellerLabel">'+shop+'Продавец</div>';
el('scene').insertAdjacentHTML('beforeend','<div id="roles">'+labels+
  '<div id="active" aria-hidden="true"><div id="lit">'+labels+'</div></div></div>');
function sheet(id,dim,p) {
  style(dim,{opacity:p});
  style(id,{display:p>0?'block':'none',transform:'translateY('+(100*(1-p))+'%)'});
}
function sequence(n) {
  const [a,b,c,d]=changes.map(([l,r])=>ease(n,l,r)),pos=a-b+c-d;
  const x=Math.round(pos*3900)/10;
  style('shop',{transform:'translateX('+-x+'px)',visibility:x===390?'hidden':'visible'});
  style('work',{transform:'translateX('+(390-x)+'px)',visibility:x===0?'hidden':'visible'});
  style('roles',{opacity:clamp((n-59)/15)});
  style('active',{transform:'translateX('+(100*pos)+'%)'});
  style('lit',{transform:'translateX('+(-50*pos)+'%)'});
  // The same scene has the same background and active role every time it returns.
  style('cool',{opacity:pos});
  const zoom=(s,h,l,r)=>ease(n,s,h)-ease(n,l,r);
  const card=zoom(70,88,184,206),choice=zoom(427,441,494,511),request=zoom(511,528,738,765);
  const reference=zoom(888,905,929,948),quote=zoom(1017,1038,1132,1157);
  const offer=zoom(1218,1237,1365,1390),receipt=zoom(1449,1464,1499,1516);
  const z=.47*card+.42*choice+.43*request+.32*reference+.40*quote+.39*offer;
  move(n,'phone',-139-740*z-148*receipt,1+z+.20*receipt);
  highlight(n,'hotExample',98,184);
  note(n,79,201,'#shop',164,459,true,'В карточке торта на заказ —\n<b>вкусы и цены за 1 кг</b>');
  highlight(n,'hotAdd',238,312);
  note(n,237,308,'#work',195,625,true,'Продавец может добавить\nтакой торт в каталог');
  slide(n,'editor',312);
  highlight(n,'hotSwitch',325,382);
  note(n,323,380,'#work',302,306,true,'Включает <b>«На заказ»</b>');
  show('enabled',n>=371);
  highlight(n,'hotSave',373,392);
  highlight(n,'hotChoice',433,496);
  note(n,430,496,'#shop',125,462,true,'Анна выбирает шоколадный\n<b>с вишней за 1 200 ₽/кг</b>');
  highlight(n,'hotCake',478,500);
  sheet('requestSheet','dimCake',ease(n,500,512));
  show('typed',n>=527);
  show('write',n>=527&&n<659);
  // Pause after the cake and weight, then finish the date and inscription.
  const choiceEnd=question.indexOf(' К субботе');
  const typed=1+Math.floor(clamp((n-527)/43)*(choiceEnd-1))+
    Math.floor(clamp((n-585)/63)*(question.length-choiceEnd));
  el('write').textContent=question.slice(0,typed);
  if((n-527)%15<10)el('write').insertAdjacentHTML('beforeend','<i class="cursor"></i>');
  note(n,514,648,'#shop',163,335,true,'Покупатель указывает\n<b>вид торта и вес</b>');
  highlight(n,'hotAttach',647,677);
  show('attached',n>=677);
  note(n,654,735,'#shop',160,n>=677?307:335,true,'И прикладывает фото\nдля примера');
  highlight(n,'hotSend',703,740);
  slide(n,'buyer1',740);
  show('conversation',n>=636);
  highlight(n,'hotRef',833,878);
  sheet('sampleSheet','dimSample',ease(n,878,890)-ease(n,954,966));
  highlight(n,'hotPrice',966,1015);
  sheet('quoteSheet','dimQuote',ease(n,1015,1027));
  note(n,1024,1132,'#work',156,379,true,'Продавец отправляет предложение\n<b>2 кг × 1 200 ₽ = 2 400 ₽</b>');
  for(const [key,at] of [['quote2',1052],['quote24',1059],['quote240',1066],['quote2400',1073]])show(key,n>=at);
  highlight(n,'hotQuote',1077,1135);
  show('sellerPrice',n>=1135);
  const message=ease(n,1208,1220);
  style('newCard',{opacity:message,transform:'translateY('+(1-message)*20+'px)'});
  show('buyerCart',n>=1320);
  highlight(n,'hotBuy',1222,1320);
  note(n,1229,1318,'#shop',165,548,false,'Покупатель заказывает торт\nпо кнопке <b>в чате</b>');
  slide(n,'cart',1366);
  show('done',n>=1441);
}
