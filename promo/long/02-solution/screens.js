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
 ${seller ? '<div id="tgFocus"></div>' : ""}<time>${accepted ? "10:19" : "10:18"}</time></div>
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
  "geoMap",
  "geoDetails",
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
    eventCard("order", "seller") +
    eventCard("confirmation", "accepted") +
    app +
    '<div id="push"><img src="media/mark.png"/><div class="pushBody"><strong>Лавка у Марины</strong><small>Telegram · сейчас</small><div>Заказ №1042 оформлен</div></div></div>' +
    '<div id="ring"></div>',
);
const layers = ["channel", "receipt", "order", "confirmation", "app"];
const qs = (s) => document.querySelector(s);
const checkPath = "M4 12l5 5L20 6";
const bagIcon = "M3 7h18l1 14H2ZM8 10V6a4 4 0 0 1 8 0v4";
const linkIcon = "M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 1 0 7 7l2-2";
const tg =
  '<span class="plane"><svg width="32" height="32" viewBox="0 0 24 24"><path fill="white" d="M2 11 21 3Q23 2 22 6L19 20Q18.7 22 17 21L9.5 15.5Q8.7 15 9.6 14.1L17.2 7.4 7 13.7 2 12.5Q0 12 2 11Z"/></svg></span>';
// Для двух телефонов в кадре используются те же сообщения, что и для крупных планов.
const duplicate = (name, kind) =>
  eventCard(name, kind)
    .replaceAll('id="tgFocus"', 'class="peerFocus"')
    .replaceAll('id="earlier"', 'class="oldNotice"');
phone(
  "previous",
  '<div class="chat layer"><div id="priorThread"><img src="media/lost.webp"><div id="lossMark"></div></div>' +
    header("личный чат").replace("Лавка у Марины", "Анна").replace(mark, anna) +
    composer(true) +
    "</div>",
);
phone(
  "peer",
  duplicate("copyReceipt", "buyer") +
    duplicate("copyOrder", "seller") +
    duplicate("copyConfirmation", "accepted"),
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
const notes = [
  [7.08, 10.82, "Разместите ссылку<br><em>в своём канале</em>", linkIcon, "link"],
  [11.62, 14.27, "Витрина открывается<br><em>прямо в Telegram</em>", checkPath, 1000],
  [14.34, 16.65, "Сразу видно, что есть<br><em>в наличии</em>", listIcon, 264],
  [16.68, 19.53, "Есть кнопка «+» —<br><em>хлеб можно заказать</em>", plusIcon, 252, "#009963"],
  [19.56, 22.69, "Круассаны закончились.<br><em>Добавить их нельзя</em>", minusIcon, 252, "#d65138"],
  [23.04, 26.88, "Всё о товаре —<br><em>в его карточке</em>", photoIcon, 152],
  [26.93, 29.19, "Для каждой фасовки<br><em>своя цена</em>", payIcon, 174],
  [29.24, 31.14, "Видно, <em>сколько осталось</em>", bagIcon, 174],
  [31.18, 33.77, "<em>Вес и состав</em>", sheetIcon, 174],
  [35.04, 37.38, "Анна проверяет корзину<br>и <em>переходит к оформлению</em>", bagIcon, 1330],
  [37.91, 39.25, "<em>Адрес доставки</em>", pinIcon, 1320],
  [39.34, 42.34, "Адрес по геолокации<br><em>в одно нажатие</em>", pinIcon, 205],
  [42.42, 45.38, "Анна проверяет адрес<br>и <em>сохраняет его</em>", checkPath, 205],
  [45.71, 48.26, "Выбирает день<br>и <em>время доставки</em>", timeIcon, 145],
  [48.32, 50.37, "<em>Способ оплаты</em>", payIcon, 145],
  [50.42, 53.68, "Доставка <em>бесплатна</em><br>К оплате <em>290 ₽</em>", bagIcon, 145],
  [61.96, 64.54, "Заказ уже <em>на главной</em>", bagIcon, 1142],
  [77.68, 80.32, "Номер заказа<br>и <em>время доставки</em>", timeIcon, 1400],
  [80.37, 82.9, "Покупатель<br>и <em>адрес доставки</em>", personIcon, 182],
  [82.97, 85.52, "Что и <em>сколько собрать</em>", bagIcon, 182],
  [85.59, 88.22, "Итоговая сумма<br>и <em>способ оплаты</em>", payIcon, 182],
  [88.53, 90.14, "Марина <em>приняла заказ</em>", checkPath, 256, "#009963"],
];
const roles = [
  [64.58, 66.94, "Анна · покупатель", "Бот прислал уведомление", false, 1344],
  [67, 69.66, "Анна · покупатель", "Подтверждение в Telegram", false, 356],
  [73.4, 77.26, "Марина · продавец", "Заказ уже в Telegram-боте", true, 354],
  [92, 95.37, "Анна · покупатель", "Бот сообщил, что заказ принят", false, 330],
];
const sellerStill = el("app").cloneNode(true);
sellerStill.id = "sellerStill";
sellerStill.querySelectorAll("#view > *:not(#accepted)").forEach((node) => node.remove());
sellerStill.querySelectorAll("[id]").forEach((node) => {
  node.className = "frozen-" + node.id;
  node.removeAttribute("id");
});
qs("#peer .glass").appendChild(sellerStill);
