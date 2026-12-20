const el = (id) => document.getElementById(id),
  scale = 1500 / 870;
const path = (d, s = 24) =>
  '<svg viewBox="0 0 24 24" width="' +
  s +
  '" height="' +
  s +
  '" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  d +
  '"/></svg>';
function phone(id, html) {
  el("scene").insertAdjacentHTML(
    "beforeend",
    '<div class="phone" id="' +
      id +
      '"><i class="side"></i><div class="glass">' +
      html +
      '<div class="status"><span>9:41</span><svg width="81" height="17" viewBox="0 0 81 17" fill="currentColor"><path d="M0 10h3v5H0zm5-3h3v8H5zm5-3h3v11h-3zm5-3h3v14h-3z"/><path d="M24 6q9-8 18 0m-15 3q6-5 12 0m-9 3q3-3 6 0" stroke="currentColor" fill="none" stroke-width="2.4"/><circle cx="33" cy="14" r="1.2"/><rect x="49" y="2" width="26" height="13" rx="4" stroke="currentColor" fill="none"/><rect x="51" y="4" width="22" height="9" rx="2"/><rect x="77" y="6" width="2" height="5" rx="1"/></svg></div><div class="island"></div><div class="handle"></div></div></div>',
  );
}

const mark = '<img src="media/mark.png" alt="">',
  anna = '<span class="anna">А</span>';
const chatIcon = path("M21 11.5a9 9 0 0 1-9 9H4l1.4-3.2a9 9 0 1 1 15.6-5.8M8 10h8M8 14h5", 24);
const header = (kind) =>
  '<header><div class="back">' +
  path("m16 3-9 9 9 9", 21) +
  "Чаты</div><b>Лавка у Марины</b><small>" +
  kind +
  "</small>" +
  mark +
  "</header>";
const day = '<div class="day">Сегодня, 20 декабря</div>';
const composer = (seller) =>
  '<div class="composer">' +
  (seller ? mark : anna) +
  "<div>Сообщение</div>" +
  path("M9 5a3 3 0 1 1 6 0v7a3 3 0 1 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3", 22) +
  "</div>";
const channel = `<section class="chat layer" id="channel">${header("канал")}
<div id="pinned"><b>Закреплённое сообщение</b>Посмотреть ассортимент и заказать</div>
<div class="day" style="top:199px">Сегодня, 20 декабря</div>
<section id="post"><div class="photos"><img src="media/bread.jpg"><img src="media/croissant.jpg"></div>
<p>Сегодня испекли свежий хлеб и круассаны!</p><div id="link">Посмотреть ассортимент и заказать</div><time>${path("M1 12q11-17 22 0-11 17-22 0 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0", 15)} 10:08</time></section>
<footer>${path("M5 16V9a7 7 0 0 1 14 0v7l2 2H3zM10 21h4", 19)}Убрать звук</footer></section>`;
function eventCard(id, who) {
  const seller = who === "seller",
    accepted = who === "accepted";
  const title = seller ? "Новый заказ" : accepted ? "Заказ принят" : "Заказ оформлен";
  return `<section id="${id}" class="layer chat">${header("бот")}${day}
 ${accepted ? '<div id="earlier">Заказ №1042 оформлен <time>10:18</time></div>' : ""}
 <div class="tg" id="${id}Card" style="top:${seller ? 308 : accepted ? 372 : 309}px">
 <div class="msg"><div class="shop">Лавка у Марины</div><b>Заказ №1042</b>
 <div class="state">${title}</div>
 290 ₽ · Не оплачен<br>Сегодня, 20 декабря · 19:00–20:00<br>Доставка · ул. Садовая, 12
 ${seller ? '<div class="item">Хлеб на закваске · Целый × 1</div>' : ""}
<time>${accepted ? "10:19" : "10:18"}</time></div>
 <div class="act">${seller ? "<span>Принять</span><span>Открыть</span>" : "<span>Открыть заказ</span>"}</div>
 </div>${composer(seller)}</section>`;
}
const plates = [
  "shop",
  "shopScroll",
  "homeOrder",
  "bread",
  "crumb",
  "details",
  "whole",
  "added",
  "cart",
  "checkout",
  "geoSearch",
  "address",
  "slot",
  "cash",
  "done",
  "placed",
  "scroll",
  "total",
  "accepted",
];
const plateImage = (name, id = name) => '<img id="' + id + '" src="media/' + name + '.webp">';
const app = `<section class="layer" id="app"><div id="mini">Закрыть<strong>Лавка у Марины</strong>${path("M2 12a10 10 0 1 0 20 0a10 10 0 0 0-20 0M7 12h.1M12 12h.1M17 12h.1", 23)}</div>
<div id="view">${plates.map((x) => plateImage(x)).join("")}<div id="gallery">${plateImage("bread", "slide1")}${plateImage("crumb", "slide2")}</div><div id="emphasis"></div><div id="target"></div><div id="swipe"></div></div></section>`;
phone(
  "device",
  channel +
    eventCard("receipt", "buyer") +
    eventCard("confirmation", "accepted") +
    app +
    '<div id="push"><img src="media/mark.png"/><div class="pushBody"><strong>Лавка у Марины</strong><small>Telegram · сейчас</small><div>Заказ №1042 оформлен</div></div></div>' +
    '<div id="ring"></div>',
);
// Два разных телефона. Чаты Анны остаются слева, кабинет Марины открывается справа.
phone("merchant", eventCard("order", "seller"));
for (const id of ["device", "merchant"]) {
  el(id).insertAdjacentHTML("afterbegin", '<div class="cover"></div>');
}
const layers = ["channel", "receipt", "order", "confirmation", "app"];
const qs = (s) => document.querySelector(s);
const checkPath = "M4 12l5 5L20 6";
const bagIcon = "M3 7h18l1 14H2ZM8 10V6a4 4 0 0 1 8 0v4";
const linkIcon = "M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 1 0 7 7l2-2";
// Слева появляется прежняя переписка из первой части.
phone(
  "previous",
  '<div class="chat layer"><div id="priorThread"><img src="media/lost.webp"><div id="lossMark"></div></div>' +
    header("личный чат").replace("Лавка у Марины", "Анна").replace(mark, anna) +
    composer(true) +
    "</div>",
);
qs("#previous .status span").textContent = "10:37";
const photoIcon = "M3 4H21V20H3ZM3 17L10 10L15 15L18 12L21 15M16.5 8h.1";
const pinIcon = "M19 10Q19 15 12 22 5 15 5 10a7 7 0 1 1 14 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0";
const payIcon = "M3 5H21V19H3ZM3 9H21M7 15H12";
const timeIcon = "M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M12 6V12L16 14";
const personIcon = "M16 8A4 4 0 1 1 8 8A4 4 0 1 1 16 8M4 21Q4 14 12 14T20 21";
const sheetIcon = "M5 3H19V21H5ZM9 8H15M9 12H15M9 16H13";
const listIcon = "M4 6H5M9 6H20M4 12H5M9 12H20M4 18H5M9 18H20";
const plusIcon = "M4 12H20M12 4V20";
const minusIcon = "M5 12H19";
// Координаты острия подписи указаны относительно интерфейса 390 × 780.
// Третье значение помещает подпись под объектом.
const notes = [
  [7.08, 10.82, "Разместите ссылку<br><em>в своём канале</em>", linkIcon, "link"],
  [11.62, 14.27, "Витрина открывается<br><em>прямо в Telegram</em>", checkPath, [195, 216, true]],
  [14.78, 16.76, "Сразу видно, что есть <em>в наличии</em>", listIcon, [195, 377]],
  [16.8, 19.55, "Есть кнопка «+» —<br><em>хлеб можно заказать</em>", plusIcon, [117, 377], "#009963"],
  [19.6, 22.69, "Круассаны закончились.<br><em>Добавить их нельзя</em>", minusIcon, [287, 377], "#d65138"],
  [23.21, 26.86, "Всё о товаре — <em>в его карточке</em>", photoIcon, [195, 84]],
  [27.13, 29.18, "У каждой фасовки <em>своя цена</em>", payIcon, [99, 433]],
  [29.25, 31.13, "Видно, <em>сколько осталось</em>", bagIcon, [70, 540], "#009963"],
  [31.19, 33.73, "<em>Вес и состав</em>", sheetIcon, [100, 568]],
  [35.07, 36.57, "Анна <em>проверяет корзину</em>", bagIcon, [195, 281, true]],
  [36.63, 37.43, "<em>К оформлению</em>", checkPath, [195, 703]],
  [37.99, 39.25, "<em>Адрес доставки</em>", pinIcon, [104, 193, true]],
  [39.56, 41.41, "Адрес по геолокации<br><em>в одно нажатие</em>", pinIcon, [195, 660], "#009963"],
  [42.01, 43.91, "<em>Адрес уже заполнен</em>", checkPath, [112, 193, true], "#009963"],
  [43.95, 46.44, "<em>День и время</em> доставки", timeIcon, [184, 383, true]],
  [46.5, 48.78, "<em>Способ оплаты</em>", payIcon, [112, 407]],
  [48.86, 50.64, "Доставка <em>бесплатна</em>", bagIcon, [288, 564], "#009963"],
  [50.71, 52.49, "К оплате <em>290 ₽</em>", payIcon, [294, 606]],
  [62.21, 64.54, "Заказ уже <em>на главной</em>", bagIcon, [120, 123, true]],
  [
    64.81,
    66.79,
    "Бот присылает <em>Анне</em><br>подтверждение заказа",
    checkPath,
    [175, 147, true, "tg"],
    "#147ccb",
  ],
  [
    67.39,
    69.55,
    "Бот присылает <em>Анне</em><br>подтверждение заказа",
    checkPath,
    [146, 309, false, "tg"],
    "#147ccb",
  ],
  [
    70.84,
    74.87,
    "Тот же заказ бот<br>отправляет <em>Марине</em>",
    bagIcon,
    [146, 308, false, "tg"],
    "#147ccb",
  ],
  [74.99, 77.11, "Марина <em>открывает заказ</em>", sheetIcon, [274, 602, true, "tg"]],
  [77.78, 80.33, "<em>Время доставки</em>", timeIcon, [124, 150, true]],
  [80.41, 82.87, "Кому и <em>куда доставить</em>", personIcon, [121, 213]],
  [83.02, 85.47, "<em>Что собрать</em>", bagIcon, [120, 437]],
  [85.91, 88.23, "Сумма и <em>способ оплаты</em>", payIcon, [195, 523]],
  [88.54, 89.79, "Марина <em>приняла заказ</em>", checkPath, [120, 144, true], "#009963"],
  [
    91.14,
    95.19,
    "Бот сообщает <em>Анне</em>,<br>что заказ принят",
    checkPath,
    [140, 372, false, "tg"],
    "#009963",
  ],
];

// Одна и та же плашка сопровождает заказ от оформления до принятия.
const roles = [
  [61.6, 70.19, "Анна · покупатель", false],
  [70.19, 90.41, "Марина · продавец", true],
  [90.41, 95.32, "Анна · покупатель", false],
];
