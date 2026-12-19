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
const messages = ["Сколько стоит хлеб?", "А круассаны есть?", "Куда перевести?", "Можно к 19:00?", "И молоко добавьте"];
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
    '<img id="badge" src="frames/mark.png"><div id="brandName">Лавка у Марины</div><div class="tabs">' +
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
const shot = (id) => '<div class="shot" id="' + id + '"><img src="frames/' + id + '.png"></div>';
phone(
  "buyer",
  '<div id="bot"><header><div class="back">' +
    path("M15 5l-7 7 7 7") +
    'Чаты</div><b>Лавка у Марины</b><small>бот</small><img src="frames/mark.png"></header><div id="bubble"><b>@marina_lavka_bot</b><p>Свежая выпечка каждый день</p><div id="open">Открыть магазин</div></div><div class="composer">' +
    path("M8 12l7-7q5-3 6 1q1 2-2 5l-8 8q-6 6-9 0q-2-4 2-8l9-9M7 15l9-9") +
    "<div>Сообщение</div>" +
    path("M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 10a7 7 0 0 0 14 0M12 17v5") +
    "</div></div>" +
    ["shop", "first", "both", "cart", "done"].map(shot).join(""),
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
const rows = [...document.querySelectorAll(".row")];
const ring = document.createElement("div");
ring.id = "ring";
const captions = [
  [0, 3, "Принимаете заказы в личке?"],
  [3, 5, "Теперь у вас свой магазин"],
  [5, 11, "Покупатели выбирают сами"],
  [11, 15, "А вам — готовый заказ"],
  [15, 17, "В Telegram и на сайте"],
];
const clamp = (x) => Math.min(1, Math.max(0, x));
function ease(t, a, b) {
  const x = clamp((t - a) / (b - a));
  if (x === 0 || x === 1) return x;
  let lo = 0,
    hi = 1,
    m;
  for (let i = 0; i < 17; i++) {
    m = (lo + hi) / 2;
    if (3 * m * (1 - m) * (0.65 * (1 - m) + 0.35 * m) + m ** 3 < x) lo = m;
    else hi = m;
  }
  return m * m * (3 - 2 * m);
}
function visible(id, show) {
  el(id).style.visibility = show ? "visible" : "hidden";
}
function tapXY(id) {
  const r = el(id);
  return [r.offsetLeft + r.offsetWidth / 2, r.offsetTop + r.offsetHeight / 2];
}
const taps = [
  [5.6, ...tapXY("open")],
  ...[7, 7.8, 8.8, 9.8].map((t, i) => {
    let [x, y] = targets[["shop", "first", "both", "cart"][i]];
    return [t, x, 48 + y];
  }),
  [12.3, ...tapXY("notice")],
];
function frame(i) {
  const t = i / 30;
  const c = captions.find((x) => t >= x[0] && t < x[1]);
  visible("scene", t < 17);
  visible("who", !!c);
  visible("title", !!c);
  visible("end", t >= 17);
  const offset = 3.6 * Math.sin((Math.PI * t) / 6);
  el("ground").style.background =
    "linear-gradient(180deg,#ff004d 0%,rgb(255,61,51) " + (50 + offset) + "%,#ff7a1a 100%)";
  if (c) {
    const [start, end, txt] = c;
    const a = clamp((t - start) / 0.3),
      b = clamp((end - t) / 0.2);
    const h = el("title");
    h.innerText = txt;
    h.style.opacity = Math.min(a, b);
    h.style.transform = "translate(-50%," + 16 * (1 - a) + "px) scaleX(" + Math.min(1, 919 / h.offsetWidth) + ")";
    el("who").innerText = start === 5 ? "Покупатель" : "Вы";
  }
  const p = ease(t, 4.9, 5.3),
    q = ease(t, 10.9, 11.3),
    z = ease(t, 13.2, 13.7) - ease(t, 14.3, 14.8);
  for (const [id, dy] of [
    ["chats", -p],
    ["buyer", 1 - p - q],
    ["vendor", 1 - q],
  ]) {
    const m = id === "vendor" ? z : 0;
    const obj = el(id);
    obj.style.display = Math.abs(dy) === 1 || t >= 17 ? "none" : "block";
    obj.style.transform = "translateY(" + (dy * 1710 + 48 * m) + "px) scale(" + scale * (1 + 0.6 * m) + ")";
  }
  if (t < 5.3) {
    const u = clamp((t - 3) / 0.6),
      collapse = u * u * (3 - 2 * u);
    rows.forEach((row, j) => {
      const a = ease(t, arrivals[j], arrivals[j] + 0.26);
      const y = arrivals.slice(j + 1).reduce((sum, u) => sum + 99 * ease(t, u, u + 0.26), -99 * (1 - a));
      row.style.transform =
        "translateY(" + (y * (1 - collapse) + 222.5 * collapse) + "px) scale(" + (1 - collapse) + ")";
      row.style.opacity = a * clamp((1 - collapse) * 3);
    });
    const count = arrivals.filter((n) => n <= t).length;
    el("count").innerText = counts[count - 1] || "";
    visible("count", count && t < 3.6);
    el("badge").style.transform = "scale(" + (1.1 * ease(t, 3.6, 3.88) - 0.1 * ease(t, 3.88, 4)) + ")";
    el("brandName").style.opacity = ease(t, 3.66, 4);
  }
  visible("shop", t >= 5.7);
  visible("first", t >= 7.1);
  visible("both", t >= 7.9);
  visible("cart", t >= 8.9);
  visible("done", t >= 10.2);
  el("shop").style.transform = "translateY(" + (1 - ease(t, 5.7, 6.1)) * 100 + "%)";
  el("shop").style.borderRadius = (1 - ease(t, 5.7, 6.1)) * 28 + "px";
  el("cart").style.transform = "translateX(" + (1 - ease(t, 8.9, 9.25)) * 100 + "%)";
  el("cart").style.filter = t >= 9.9 && t < 10.2 ? "brightness(.97)" : "none";
  const note = ease(t, 11.3, 11.62);
  el("notice").style.transform = "translateY(" + -440 * (1 - note) + "px)";
  el("notice").style.opacity = note;
  const slide = ease(t, 12.4, 12.75);
  el("seller").style.transform = "translateX(" + (1 - slide) * 100 + "%)";
  el("vendor").style.color = slide < 0.5 ? "white" : "#111";
  el("vendor").querySelector(".status span").style.opacity = slide < 0.5 ? 0 : 1;
  ring.remove();
  for (const [start, x, y] of taps)
    if (t >= start && t < start + 0.26) {
      const r = (120 - 40 * clamp((t - start) / 0.15)) / scale;
      Object.assign(ring.style, {
        left: x + "px",
        top: y + "px",
        width: r + "px",
        height: r + "px",
        opacity: 0.6 * clamp((start + 0.26 - t) / 0.11),
      });
      document.querySelector((start > 11 ? "#vendor" : "#buyer") + " .glass").append(ring);
    }
  visible("links", t >= 15 && t < 17);
  Array.from(el("links").children).forEach((o, j) => {
    const u = ease(t, 15 + j * 0.2, 15.4 + j * 0.2);
    o.style.opacity = u;
    o.style.transform = "translateY(" + (1 - u) * 110 + "px) scale(" + (1 + 0.15 * u) + ")";
  });
  Array.from(el("end").children).forEach((o, j) => {
    const start = 17 + [0, 0.2, 0.5, 0.8][j];
    o.style.opacity = clamp((t - start + 0.033333) / 0.18);
    if (!j) o.style.transform = "scale(" + (0.8 + 0.2 * ease(t, 17, 17.25)) + ")";
  });
}
