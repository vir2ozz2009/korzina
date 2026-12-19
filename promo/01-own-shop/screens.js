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
const silhouette = "M5 21v-1a7 6 0 0 1 14 0v1 M16.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0";
const icons = [
  silhouette,
  "M8 3L4 4Q2 5 5 12T18 21Q21 21 21 16L16 14 14 16Q8 13 8 10L10 8Z",
  "M5 18Q-1 14 4 6Q10 0 19 5Q26 11 19 17Q15 20 9 19L4 21Z",
  "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
];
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
const messages = [
  "Сколько стоит хлеб?",
  "А круассаны есть?",
  "Куда перевести?",
  "Можно к 19:00?",
  "И молоко добавьте",
];
const colors = ["#9057d9", "#429adf", "#0bb2a4", "#ff8749", "#e35d95"];
const arrivals = [0.3, 0.8, 1.3, 1.8, 2.3];
const counts = [4, 9, 14, 19, 23];
phone(
  "chats",
  '<div class="bar">Изм.<b>Чаты</b>' +
    path("M13 4H5Q3 4 3 6V19Q3 21 5 21H18Q20 21 20 19V12M9 15l2-5L19 2L22 5L14 13Z") +
    "</div>" +
    '<div class="search">' +
    path("M16 10a6 6 0 1 0-12 0a6 6 0 1 0 12 0M15 15l6 6", 18) +
    'Поиск</div><div id="rows">' +
    messages
      .map(
        (txt, i) =>
          '<div class="row"><div class="person" style="background:linear-gradient(155deg,' +
          colors[i] +
          "bd," +
          colors[i] +
          ')">' +
          (i ? path(silhouette, 35) : "А") +
          "</div><div><b>" +
          (i ? "Покупатель" : "Анна") +
          '</b><div class="preview">' +
          txt +
          '</div></div><time>9:41</time><div class="new">' +
          [4, 5, 5, 5, 4][i] +
          "</div></div>",
      )
      .join("") +
    "</div>" +
    '<div class="tabs">' +
    ["Контакты", "Звонки", "Чаты", "Настройки"]
      .map(
        (n, i) =>
          '<div class="tab ' +
          (i === 2 ? "active" : "") +
          '">' +
          path(icons[i]) +
          n +
          (i === 2 ? '<span id="count"></span>' : "") +
          "</div>",
      )
      .join("") +
    "</div>",
);

function chat(sending) {
  const contact = sending
    ? '<b>Анна</b><div class="avatar">А</div>'
    : '<b>Лавка у Марины</b><img src="frames/mark.png">';
  return (
    '<div class="chat ' +
    (sending ? "outgoing" : "incoming") +
    '"><header><div class="back">' +
    path("M15 5l-7 7 7 7") +
    "Чаты</div>" +
    contact +
    "<small>в сети</small></header>" +
    '<div class="dialog"><div class="msg">Сколько стоит хлеб?<time>9:41</time></div>' +
    '<div class="msg">А круассаны есть?<time>9:41</time></div>' +
    '<div class="store"><b><img src="frames/mark.png">Лавка у Марины</b>' +
    '<div class="open">Открыть магазин</div></div></div>' +
    '<div class="composer">' +
    path("M8 12l7-7q5-3 6 1q1 2-2 5l-8 8q-6 6-9 0q-2-4 2-8l9-9M7 15l9-9") +
    "<div>Сообщение</div>" +
    path("M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 10a7 7 0 0 0 14 0M12 17v5") +
    "</div></div>"
  );
}
const topBar =
  '<div class="mini"><div class="panel telegram">Закрыть<strong>Лавка у Марины</strong>' +
  path("M2 12a10 10 0 0 1 20 0a10 10 0 0 1-20 0M7 12h.1M12 12h.1M17 12h.1") +
  "</div></div>";
function shot(id) {
  return (
    '<div class="shot" id="' +
    id +
    '"><img src="frames/' +
    (id === "site" ? "shop" : id) +
    '.png">' +
    (id === "seller" ? "" : topBar) +
    "</div>"
  );
}
document.querySelector("#chats .glass").insertAdjacentHTML("beforeend", chat(true));
phone("buyer", chat(false) + ["shop", "first", "both", "cart", "done"].map(shot).join(""));
phone("browser", shot("site"));
document
  .querySelector("#site .mini")
  .insertAdjacentHTML(
    "beforeend",
    '<div class="panel web">' +
      path("M8 10V6a4 4 0 0 1 8 0v4M6 10h12v10H6Z", 15) +
      "marina.korzina.app" +
      path("M19 10a7 7 0 1 0 0 5M19 4v6h-6", 18) +
      "</div>",
  );
phone(
  "vendor",
  '<div id="lock"><div id="locktime">9:41</div><div id="notice"><img src="frames/mark.png"><div><b>Лавка у Марины</b><p>Новый заказ №1042 · 450 ₽</p></div><small>сейчас</small></div>' +
    path("M8 9V6a4 4 0 1 1 8 0v3M6 10h12v10H6z", 25).replace(
      "<svg ",
      '<svg style="position:absolute;top:83px;left:182px" ',
    ) +
    "</div>" +
    shot("seller"),
);
