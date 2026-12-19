// 21B. 40.4 s. A baker creates a made-to-order cake. The customer specifies the occasion and orders it.
const first='intro',last=1122,tint=['#ff8fa3','#ffa88a','#ffc48a'];
setText('Товары на заказ —<span>это просто</span>',99,'На заказ — это просто');
const question='С вишней к субботе. Надпись «С днём рождения!»';
const offset=264;
phone('intro',screen(picture('example','cake')+focus('hotExample')));
phone('creator',screen(picture('catalog')+focus('hotAdd')+
  wrap('editor',picture('draft','draft','png')+picture('enabled','enabled','png')+focus('hotSwitch')+focus('hotSave'))));
const setupTaps=[[219,'creator',195,704],[274,'creator',338,381],[304,'creator',195,786]];
const orderTaps=[[109,'cakePhone',133,786],[269,'cakePhone',195,768],[410,'seller',195,704],[490,'seller',195,768],[621,'buyer',167,422],[664,'buyer',167,422],[742,'buyer',195,780]];
const taps=setupTaps.concat(orderTaps.map(([t,...rest])=>[offset+t,...rest]));
phone('cakePhone',screen(picture('cake')+focus('hotCake')+wrap('dimCake','','cover')+wrap('requestSheet',picture('request')+picture('typed')+'<div id="write"></div>','drawer')+picture('buyer1')));
phone('seller',screen(picture('seller1')+focus('hotPrice')+wrap('dimQuote','','cover')+wrap('quoteSheet',['quote','quote2','quote24','quote240','quote2400'].map(id=>picture(id)).join(''),'drawer')+picture('sellerPrice')));
phone('buyer',screen(picture('chat','buyer1')+wrap('newCard',picture('buyerPrice')+picture('buyerCart')+focus('hotBuy'))+picture('cart')+picture('done')));
function sheet(id,dim,p) {
  style(dim,{opacity:p});
  style(id,{display:p>0?'block':'none',transform:'translateY('+(100*(1-p))+'%)'});
}
function sequence(f) {
  const close=ease(f,62,77)-ease(f,154,169);
  move(f,'intro',-354*close-1970*ease(f,167,179),1+.6*close,0,f<179);
  highlight(f,'hotExample',73,156);
  const edit=ease(f,230,242)-ease(f,286,298);
  move(f,'creator',1840*(1-ease(f,179,191))-1970*ease(f,309,321),1+.18*edit,0,f>=179&&f<321);
  highlight(f,'hotAdd',188,222);
  slide(f,'editor',222);
  highlight(f,'hotSwitch',233,293);
  show('enabled',f>=277);
  note(f,232,295,'#creator .screen',308,303,true,'Продавец создаёт товар\nи включает «На заказ»');
  highlight(f,'hotSave',290,307);
  const n=f-offset;
  const z=ease(n,128,143)-ease(n,271,286);
  move(n,'cakePhone',1840*(1-ease(n,57,69))-545*z-1970*ease(n,299,311),1+.6*z,0,n>=57&&n<311);
  highlight(n,'hotCake',79,112);
  sheet('requestSheet','dimCake',ease(n,112,124));
  note(n,137,251,'#cakePhone .screen',160,335,true,'Покупатель пишет свои пожелания');
  show('typed',n>=155);
  show('write',n>=155&&n<263);
  const typed=Math.min(question.length,1+Math.floor(clamp((n-155)/99)*question.length));
  el('write').textContent=question.slice(0,typed);
  if((n-155)%15<10)el('write').insertAdjacentHTML('beforeend','<i class="cursor"></i>');
  slide(n,'buyer1',272);
  const b=ease(n,353,368)-ease(n,480,495),q=ease(n,413,428)-ease(n,480,495);
  move(n,'seller',1840*(1-ease(n,311,323))-91*b-389*q-1970*ease(n,496,508),1+.16*b+.44*q,0,n>=311&&n<508);
  highlight(n,'hotPrice',340,413);
  note(n,337,410,'#seller .screen',195,628,true,'Продавец предлагает цену');
  sheet('quoteSheet','dimQuote',ease(n,413,425));
  for(const [key,at] of [['quote2',443],['quote24',449],['quote240',455],['quote2400',461]]) show(key,n>=at);
  show('sellerPrice',n>=493);
  const c=ease(n,543,558)-ease(n,666,681);
  const d=ease(n,776,791)-ease(n,837,852);
  move(n,'buyer',1840*(1-ease(n,508,520))+157*c+194*d,1+.6*c+.38*d,0,n>=508);
  const quote=ease(n,537,547);
  style('newCard',{opacity:quote,transform:'translateY('+(1-quote)*28+'px)'});
  show('buyerCart',n>=624);
  highlight(n,'hotBuy',555,624);
  slide(n,'cart',667);
  // A direct editorial cut skips the form, which still exists in the store.
  show('done',n>=753);
}
