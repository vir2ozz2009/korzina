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
const entrance = `<section class="chat layer" id="bot">${header("бот")}${day}
<div id="greeting"><div id="hello">${mark}<b>Лавка у Марины</b><span>@marina_lavka_bot</span></div><div class="botbar"><b>Начать</b></div></div>
<div id="welcome"><div class="sent" style="bottom:261px">/start <small>10:15 ✓✓</small></div>
<section class="tg" style="bottom:97px"><div class="msg" style="font-size:19px">Откройте витрину магазина<time>10:15</time></div><div class="act"><span>Открыть витрину</span></div></section>${composer(false)}</div></section>`;
const rows = [
  ["Лавка у Марины", "🟡 Новый заказ · №1042", "10:18"],
  ["Вера", "Я буду после шести", "10:11", "#288e87"],
  ["Кирилл", "Спасибо!", "10:05", "#bf6734"],
  ["Денис", "Фотография", "9:58", "#457fdc"],
  ["Ира", "Спасибо, всё получила", "9:41", "#0f998a"],
  ["Олег", "До встречи", "9:32", "#4096c9"],
  ["Юлия", "Фотография", "Вчера", "#c25e99"],
  ["Сергей", "Добрый вечер!", "Вчера", "#bf693e"],
];
const inbox = `<section id="inbox" class="layer"><div class="bar"><span>Изм.</span>Чаты<span>${path("M12 5H4v16h16v-8M9 15l1-4 10-10 3 3-10 10z", 22)}</span></div><div class="search">Поиск</div>
${rows.map(([name, msg, time, color], i) => `<div class="row">${i ? '<div class="ava" style="--c:' + color + '">' + name[0] + "</div>" : mark}<div class="line"><b>${name}</b><span>${msg}</span><small>${time}</small>${i ? "" : '<div class="badge">1</div>'}</div></div>`).join("")}
<footer><div>${path("M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21a8 7 0 0 1 16 0Z")}Контакты</div><div>${path("M4 2h4l2 6-3 3 6 6 3-3 6 2v4q-1 4-9 0Q3 15 2 5Z")}Звонки</div><div style="color:#1685ed">${chatIcon}Чаты</div><div>${mark}Настройки</div></footer></section>`;
function eventCard(id, who) {
  const seller = who === "seller",
    accepted = who === "accepted";
  const title = seller ? "🟡 Новый заказ" : accepted ? "Заказ принят" : "Заказ оформлен";
  return `<section id="${id}" class="layer chat">${header("бот")}${day}
 <div class="tg" id="${id}Card" style="top:${seller ? 298 : 314}px">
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
    entrance +
    eventCard("receipt", "buyer") +
    inbox +
    eventCard("order", "seller") +
    eventCard("confirmation", "accepted") +
    app +
    '<div id="ring"></div>',
);
const layers = ["channel", "bot", "receipt", "inbox", "order", "confirmation", "app"];
const qs = (s) => document.querySelector(s);
const notes = [
  [
    7.25,
    9.61,
    "Одна ссылка <em>для покупателей</em>",
    "M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 1 0 7 7l2-2",
  ],
  [12.03, 13.85, "Без установки <em>приложений</em>", "M4 12l5 5L20 6"],
  [26, 27.92, "Покупатель сам<br><em>находит ответы</em>", "M4 12l5 5L20 6"],
];
const questions = [
  [14, 16.95, "Можно фотографию?", 198],
  [17, 19.45, "А хлеб ещё есть?", 332],
  [19.5, 22.45, "А какой состав?", 332],
  [22.5, 25.92, "Сколько граммов?", 332],
  [28, 31.46, "Сколько стоит доставка?", 171],
  [31.5, 34.44, "А сегодня привезёте?", 169],
  [34.5, 38.28, "Сколько с меня в итоге?", 208],
];
