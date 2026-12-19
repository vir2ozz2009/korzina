// 21A. 31.6 s. Product → demand in the seller's catalog → Telegram → cart → confirmation.
const first="fruit",last=858,tint=["#7fd6c2","#b9dc9e","#f3e27a"];
setText('Товар закончился.<span>Кто его ждёт?</span>',99,'Помогаем продавать больше');
phone("fruit",screen(picture("berry")+picture("waiting")+picture("confirmed")+focus("hotAsk")));
phone("stock",screen(picture("catalog")+focus('hotCount')));
const telegram='<div class="chat"><header><div class="back">'+path("M15 5l-7 7 7 7",30)+'</div><b>Лавка у Марины</b><small>@marina_lavka_bot</small><img src="assets/mark.png" alt=""></header>'+
 '<div id="arrival"><div class="note">Лавка у Марины<br><b>Привезли: Клубника</b><br>500 г<time>9:41</time></div><div id="openItem">Открыть товар'+path("M7 17 18 6M7 6h11v11",16)+'</div></div>'+
 '<div class="composer"><div class="menu">Меню</div>'+path("M8 12l7-7q5-3 6 1q1 2-2 5l-8 8q-6 6-9 0q-2-4 2-8l9-9M7 15l9-9")+'<div>Сообщение</div>'+path("M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 10a7 7 0 0 0 14 0M12 17v5")+'</div></div>';
phone('telegram',telegram+wrap('store',screen(picture('available','available','png')+picture('added','added','png')+picture('cart')+focus('hotOrder')+picture('done'))));
const taps=[[174,'fruit',85,788],[570,'telegram',181,725],[615,'telegram',133,786],[662,'telegram',322,786],[743,'telegram',195,780]];
function sequence(n){
  const a=ease(n,94,109)-ease(n,237,252);
  move(n,'fruit',-706*a-1970*ease(n,252,264),1+.6*a,0,n<264);
  show('berry',n<177);show('waiting',n>=177&&n<180);show('confirmed',n>=180);
  highlight(n,'hotAsk',107,177);
  note(n,108,173,'#fruit .screen',85,710,true,'Покупатель просит привезти ещё');
  const b=ease(n,298,313)-ease(n,424,439);
  move(n,'stock',1840*(1-ease(n,264,276))-42*b-1970*ease(n,439,451),1+.6*b,0,n>=264&&n<451);
  highlight(n,'hotCount',310,427);
  note(n,310,426,'#stock .screen',130,432,false,'<b>12 человек</b> ждут клубнику.\nВы можете заказать ещё');
  const c=ease(n,483,498)-ease(n,551,566);
  const d=ease(n,776,791)-ease(n,837,852);
  move(n,'telegram',1840*(1-ease(n,451,463))-523*c+194*d,1+.6*c+.38*d,0,n>=451);
  let got=ease(n,474,484);
  style('arrival',{opacity:got,transform:'translateY('+((1-got)*70)+'px)'});
  note(n,495,556,'#telegram .glass',184,603,true,'Товар снова в наличии.\nБот пишет покупателю');
  style('store',{display:n<573?'none':'block',transform:'translateY('+100*(1-ease(n,573,585))+'%)'});
  show('added',n>=618);
  slide(n,'cart',665);
  highlight(n,'hotOrder',697,746);
  // The checkout form is elided. Cut to the receipt, without an in-app navigation animation.
  show('done',n>=754);
}
