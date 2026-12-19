// 21B. A customer request, the seller's quote, the offer card, cart and completed order.
const first='cakePhone',last=924,tint=['#ff8fa3','#ffa88a','#ffc48a'];
setText('Товары на заказ<span>В Korzina это просто</span>',96,'Заявка стала заказом');
const question='К субботе, с надписью «С днём рождения!»';
const taps=[[109,'cakePhone',133,786],[269,'cakePhone',195,768],[410,'seller',195,704],[490,'seller',195,768],[621,'buyer',167,422],[664,'buyer',167,422],[742,'buyer',195,780],[819,'buyer',195,780]];
phone('cakePhone',screen(picture('cake')+focus('hotCake')+wrap('dimCake','','cover')+wrap('requestSheet',picture('request')+picture('typed')+'<div id="write"></div>','drawer')+picture('buyer1')));
phone('seller',screen(picture('seller1')+focus('hotPrice')+wrap('dimQuote','','cover')+wrap('quoteSheet',['quote','quote2','quote24','quote240','quote2400'].map(id=>picture(id)).join(''),'drawer')+picture('sellerPrice')));
phone('buyer',screen(picture('chat','buyer1')+wrap('newCard',picture('buyerPrice')+picture('buyerCart')+focus('hotBuy'))+picture('cart')+picture('checkout')+picture('done')));
function sheet(id,dim,p) {
  style(dim,{opacity:p});
  style(id,{display:p>0?'block':'none',transform:'translateY('+(100*(1-p))+'%)'});
}
function sequence(n) {
  const z=ease(n,128,143)-ease(n,271,286);
  move(n,'cakePhone',-545*z-1970*ease(n,299,311),1+.6*z,0,n<311);
  highlight(n,'hotCake',79,112);
  sheet('requestSheet','dimCake',ease(n,112,124));
  show('typed',n>=155);
  show('write',n>=155&&n<263);
  const typed=Math.min(question.length,1+Math.floor(clamp((n-155)/99)*question.length));
  el('write').textContent=question.slice(0,typed);
  if((n-155)%15<10)el('write').insertAdjacentHTML('beforeend','<i class="cursor"></i>');
  note(n,142,230,'#cakePhone .screen',155,335,true,'Покупатель описывает пожелания');
  slide(n,'buyer1',272);
  const b=ease(n,353,368)-ease(n,480,495),q=ease(n,413,428)-ease(n,480,495);
  move(n,'seller',1840*(1-ease(n,311,323))-91*b-389*q-1970*ease(n,496,508),1+.16*b+.44*q,0,n>=311&&n<508);
  highlight(n,'hotPrice',340,413);
  note(n,337,410,'#seller .screen',195,628,true,'Вы предлагаете цену');
  sheet('quoteSheet','dimQuote',ease(n,413,425));
  for(const [key,at] of [['quote2',443],['quote24',449],['quote240',455],['quote2400',461]]) show(key,n>=at);
  show('sellerPrice',n>=493);
  const c=ease(n,543,558)-ease(n,666,681);
  const d=ease(n,858,873)-ease(n,905,920);
  move(n,'buyer',1840*(1-ease(n,508,520))+157*c+194*d,1+.6*c+.38*d,0,n>=508);
  const quote=ease(n,537,547);
  style('newCard',{opacity:quote,transform:'translateY('+(1-quote)*28+'px)'});
  show('buyerCart',n>=624);
  highlight(n,'hotBuy',563,624);
  note(n,558,621,'#buyer .screen',167,395,false,'Покупка прямо из чата');
  slide(n,'cart',667);slide(n,'checkout',745);slide(n,'done',822);
}
