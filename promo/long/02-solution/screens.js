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
  const title = seller ? "🟡 Новый заказ" : accepted ? "Заказ принят" : "Заказ оформлен";
  return `<section id="${id}" class="layer chat">${header("бот")}${day}
 ${accepted ? '<div id="earlier">Заказ №1042 · обновление ниже <time>10:18</time></div>' : ""}
 <div class="tg" id="${id}Card" style="top:${seller ? 308 : accepted ? 372 : 309}px">
 <div class="msg"><div class="shop">Лавка у Марины</div><b>Заказ №1042</b>
 <div class="state">${title}</div>
 290 ₽ · Не оплачен<br>Сегодня, 20 декабря · 19:00–20:00<br>Доставка · ул. Садовая, 12
 ${seller ? '<div class="item">Хлеб на закваске · Целый × 1</div>' : ""}
 ${seller ? '<div id="tgFocus"></div>' : ""}<time>${accepted ? "10:36" : "10:18"}</time></div>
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
  "addresses",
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
<div id="view">${plates.map((x) => plateImage(x)).join("")}<div id="gallery">${plateImage("bread", "slide1")}${plateImage("crumb", "slide2")}</div><div id="emphasis"></div></div></section>`;
phone(
  "device",
  channel +
    eventCard("receipt", "buyer") +
    '<div class="layer" id="lock"><div class="lockTime">10:18</div><div class="lockDay">20 декабря</div><div id="push"><img src="media/mark.png"><div><div class="from">Лавка у Марины<time>10:18</time></div><div class="pushText">🟡 Новый заказ №1042</div><span>290 ₽ · Сегодня, 19:00–20:00</span></div></div></div>' +
    eventCard("order", "seller") +
    eventCard("confirmation", "accepted") +
    app +
    '<div id="ring"></div>',
);
const layers = ["channel", "lock", "receipt", "order", "confirmation", "app"];
const qs = (s) => document.querySelector(s);
const checkPath = "M4 12l5 5L20 6";
const bagIcon = "M3 7h18l1 14H2ZM8 10V6a4 4 0 0 1 8 0v4";
const linkIcon = "M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 1 0 7 7l2-2";
const tg =
  '<span class="plane"><svg width="32" height="32" viewBox="0 0 24 24"><path fill="white" d="M2 11 21 3Q23 2 22 6L19 20Q18.7 22 17 21L9.5 15.5Q8.7 15 9.6 14.1L17.2 7.4 7 13.7 2 12.5Q0 12 2 11Z"/></svg></span>';
const notes = [
  [7.08, 10.85, "Разместите ссылку<br><em>в своём канале</em>", linkIcon, "link"],
  [11.62, 13.92, "Прямо в Telegram.<br><em>Без установки приложений</em>", checkPath, 840],
  [37.19, 39.45, "Анна переходит<br><em>к оформлению</em>", bagIcon, 1340],
  [70.98, 73.94, "Заказ виден <em>на главной</em>", bagIcon, "home"],
  [83.68, 85.49, "<em>Кто и что заказал</em>", bagIcon, 275],
  [
    85.53,
    87.38,
    "<em>Куда и когда привезти</em>",
    "M19 10Q19 15 12 22 5 15 5 10a7 7 0 1 1 14 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
    1460,
  ],
  [87.42, 89.33, "<em>Сумма и способ оплаты</em>", "M3 5H21V19H3ZM3 9H21M7 15H12", 240],
  [89.5, 91.22, "Марина <em>приняла заказ</em>", checkPath, 1280],
];
// Вопросы из первого эпизода. В ответе короткий итог, рядом выделено его место в интерфейсе.
const questions = [
  [19.7, 22.21, "А хлеб ещё есть?", "Да, <em>можно заказать</em>", 20.38, 232],
  [22.24, 24.65, "А круассаны?", "Закончились, <em>заказать нельзя</em>", 22.81, 232],
  [24.89, 28.17, "Можно фотографию?", "<em>Два фото</em> в карточке", 26.56, 80],
  [28.22, 30.99, "А какой состав?", "Мука, вода, закваска, соль", 28.96, 212],
  [31.04, 33.79, "Сколько граммов?", "Целый хлеб — <em>600 г</em>", 31.77, 212],
  [33.84, 36.84, "Цена 290 ₽ актуальна?", "Да, <em>290 ₽</em> за целый хлеб", 34.79, 212],
  [39.65, 44.94, "Сколько стоит доставка?", "По этому адресу — <em>бесплатно</em>", 42.6, 170],
  [45, 48.44, "А сегодня привезёте?", "Сегодня, <em>19:00–20:00</em>", 46.61, 140],
  [48.5, 52.64, "Сколько с меня в итоге?", "К оплате — <em>290 ₽</em>", 50.27, 161],
];
const roles = [
  [67.03, 70.66, "Анна · покупатель", "Бот прислал подтверждение", false, 350],
  [74.06, 77.04, "Марина · продавец", "Новый заказ в Telegram", true, 1430],
  [79.69, 83.32, "Марина · продавец", "Открывает сообщение бота", true, 346],
  [91.34, 95.55, "Анна · покупатель", "Бот сообщил, что заказ принят", false, 330],
];
