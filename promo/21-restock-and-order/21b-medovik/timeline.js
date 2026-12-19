// One fixed device. The buyer page is on the left, the seller page on the right.
const first='phone',last=1452,tint=['#ff8fa3','#ffa88a','#ffc48a'];
setText('Товары на заказ —<span>это просто</span>',99,'На заказ — это просто');
const question='С вишней к субботе. Надпись «С днём рождения!»';
const changes=[[185,211],[377,403],[738,764],[1105,1131]];
const taps=[
  [285,195,650],[344,338,327],[365,195,732],
  [449,133,732],[608,195,642],[671,195,714],
  [809,80,178],[885,348,364],[946,195,650],[1066,195,714],
  [1251,167,480],[1297,167,480],[1364,195,726]
].map(([t,x,y])=>[t,'phone',x,y+54]);
const buyer=picture('cake')+focus('hotExample')+focus('hotCake')+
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
  const card=zoom(70,88,160,182),request=zoom(463,480,672,699);
  const reference=zoom(822,839,863,882),quote=zoom(951,972,1066,1091);
  const offer=zoom(1152,1171,1299,1324),receipt=zoom(1383,1398,1433,1450);
  const z=.47*card+.43*request+.32*reference+.40*quote+.39*offer;
  move(n,'phone',-139-740*z-148*receipt,1+z+.20*receipt);
  highlight(n,'hotExample',98,160);
  highlight(n,'hotCake',414,452);
  note(n,79,177,'#shop',164,459,true,'Так выглядит карточка\n<b>торта на заказ</b>');
  highlight(n,'hotAdd',214,288);
  note(n,213,284,'#work',195,625,true,'Продавец может добавить\nтакой торт в каталог');
  slide(n,'editor',288);
  highlight(n,'hotSwitch',301,358);
  note(n,299,356,'#work',302,306,true,'Включает <b>«На заказ»</b>');
  show('enabled',n>=347);
  highlight(n,'hotSave',349,368);
  sheet('requestSheet','dimCake',ease(n,452,464));
  show('typed',n>=485);
  show('write',n>=485&&n<593);
  const typed=Math.min(question.length,1+Math.floor(clamp((n-485)/98)*question.length));
  el('write').textContent=question.slice(0,typed);
  if((n-485)%15<10)el('write').insertAdjacentHTML('beforeend','<i class="cursor"></i>');
  note(n,466,582,'#shop',163,335,true,'Покупатель пишет свои пожелания');
  highlight(n,'hotAttach',581,611);
  show('attached',n>=611);
  note(n,588,669,'#shop',160,n>=611?307:335,true,'И прикладывает фото\nдля примера');
  highlight(n,'hotSend',637,674);
  slide(n,'buyer1',674);
  show('conversation',n>=570);
  highlight(n,'hotRef',767,812);
  sheet('sampleSheet','dimSample',ease(n,812,824)-ease(n,888,900));
  highlight(n,'hotPrice',900,949);
  sheet('quoteSheet','dimQuote',ease(n,949,961));
  note(n,958,1066,'#work',156,379,true,'Продавец указывает цену\nи отправляет предложение');
  for(const [key,at] of [['quote2',986],['quote24',993],['quote240',1000],['quote2400',1007]])show(key,n>=at);
  highlight(n,'hotQuote',1011,1069);
  show('sellerPrice',n>=1069);
  const message=ease(n,1142,1154);
  style('newCard',{opacity:message,transform:'translateY('+(1-message)*20+'px)'});
  show('buyerCart',n>=1254);
  highlight(n,'hotBuy',1156,1254);
  note(n,1163,1252,'#shop',165,508,false,'Покупатель заказывает торт\nпо кнопке <b>в чате</b>');
  slide(n,'cart',1300);
  show('done',n>=1375);
}
