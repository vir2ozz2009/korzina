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

const topBar =
  '<div class="mini"><div class="panel telegram"><div class="navBack">‹ Назад</div><strong>Лавка у Марины</strong>' +
  path("M2 12a10 10 0 0 1 20 0a10 10 0 0 1-20 0M7 12h.1M12 12h.1M17 12h.1") +
  "</div></div>";

const ring = document.createElement("div");
ring.id = "ring";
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
const sel = (q) => document.querySelector(q);
const style = (id, s) => Object.assign(el(id).style, s);
const show = (id, on) => style(id, { display: on ? "block" : "none" });
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
function touch(t, points) {
  ring.remove();
  for (const [at, x, y] of points) {
    const dt = t - at;
    if (dt < -0.00001 || dt >= 0.24) continue;
    const d = (120 - 40 * clamp(dt / 0.15)) / scale;
    Object.assign(ring.style, {
      left: x + "px",
      top: y + "px",
      width: d + "px",
      height: d + "px",
      opacity: 0.6 * clamp((0.24 - dt) / 0.09),
    });
    sel("#start .glass").append(ring);
  }
}
function tip(t, a, b, y) {
  const alpha = clamp((t - a) / 0.25);
  style("pa", {
    top: y + "px",
    opacity: Math.min(alpha, clamp((b - t) / 0.2)),
    transform: "translateX(-50%) scale(" + (0.92 + 0.08 * alpha) + ")",
  });
}
function editorial(sec, titleAt, endAt) {
  const n = sec - titleAt,
    fin = sec >= endAt;
  const blur = (titleAt ? ease(n, -0.12, 0) : 1) * (1 - clamp((n - 0.95) / 0.25));
  style("scene", {
    display: fin ? "none" : "block",
    filter: blur ? "blur(" + 31 * blur + "px) brightness(" + (1 - 0.45 * blur) + ")" : "none",
  });
  const up = clamp((n - 0.9) / 0.2);
  style("title", {
    opacity: Math.min(clamp((n - 0.12) / 0.3), 1 - up),
    transform: "translateY(calc(-50% - " + up * 60 + "px))",
  });
  const mid = 50 + 3.6 * Math.sin((Math.PI * Math.min(sec, endAt)) / 6);
  const stops = !fin ? ["#8ea2ff", "#bb9fff", "#e79bff"] : ["#ff004d", "#ff3d33", "#ff7a1a"];
  style("ground", {
    background: "linear-gradient(" + stops[0] + "," + stops[1] + " " + mid + "%," + stops[2] + ")",
  });
  style("end", { opacity: +fin });
  [...el("end").children].forEach((o, i) => {
    o.style.opacity = +(sec + 1e-6 >= endAt + [0, 0.2, 0.5, 0.8][i]);
    if (!i) o.style.transform = "scale(" + (0.8 + 0.2 * ease(sec, endAt, endAt + 0.2)) + ")";
  });
}
// All timestamps below are on the script clock, after the 1.2 s title.
const plane =
  '<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><circle cx="24" cy="24" r="24" fill="#229ed9"/><path fill="white" d="M9 23.3 36.3 12c1.8-.7 2.5.4 2.2 2.2l-4.6 22c-.4 2-1.6 2.1-3.2 1.1l-10.2-7.5c-1.2-.9-.8-1.6.1-2.5l10.1-9c.8-.8.3-1.1-.6-.5l-13.2 8.6q-.9.6-2.7.1L9 25q-2.1-.8 0-1.7"/></svg>';
const mark = '<img alt="" src="assets/mark.png">';
const arrivals = [0.3, 1.1, 1.9];
const alerts = ["Заказ оформлен", "Заказ принят", "Курьер в пути"]
  .map(
    (event, i) =>
      '<div class="notice" id="n' +
      i +
      '"><div class="face">' +
      mark +
      plane +
      '</div><div class="text"><b>Лавка у Марины <span>· №1042</span></b>' +
      event +
      "</div><time>" +
      ["26 мин", "18 мин", "сейчас"][i] +
      "</time></div>",
  )
  .join("");
const lock =
  '<div id="lock" class="shot"><img src="assets/wallpaper.svg" style="width:100%;height:100%" alt=""><div class="clock">Суббота, 19 декабря<b>9:41</b></div>' +
  alerts +
  '<div class="locks"><i>' +
  path("M8 2h8v4l-2 3v10a2 2 0 0 1-4 0V9L8 6zM8 5h8M12 12v1", 25) +
  "</i><i>" +
  path("M5 7h2l2-3h6l2 3h2q3 0 3 3v7q0 3-3 3H5q-3 0-3-3v-7q0-3 3-3M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0", 26) +
  "</i></div></div>";
const message =
  '<div id="message"><div id="card">Лавка у Марины<br>Заказ №1042<br><span class="status-text">Курьер в пути</span><br>450 ₽ · Не оплачен<br>Сегодня, 19 декабря · <span style="white-space:nowrap">19:00–20:00 · Доставка</span><br>ул. Садовая, 12<time>9:41</time></div><div class="open">Открыть заказ' +
  path("M7 17 18 6M7 6h11v11", 16) +
  "</div></div>";
const chat =
  '<div class="chat" id="chat"><header><div class="back">' +
  path("M15 5l-7 7 7 7", 31) +
  "</div><b>Лавка у Марины</b><small>бот</small>" +
  mark +
  "</header>" +
  message +
  '<div class="composer"><div class="menu">Меню</div>' +
  path("M8 12l7-7q5-3 6 1q1 2-2 5l-8 8q-6 6-9 0q-2-4 2-8l9-9M7 15l9-9") +
  "<div>Сообщение</div>" +
  path("M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 10a7 7 0 0 0 14 0M12 17v5") +
  "</div></div>";
phone("start", lock + chat);
const address =
  '<div class="mini"><div id="url" class="panel web">' +
  path("M8 10V6a4 4 0 0 1 8 0v4M6 10h12v10H6Z", 15) +
  "marina.korzina.app" +
  path("M19 10a7 7 0 1 0 0 5M19 4v6h-6", 18) +
  "</div></div>";
const toolbar =
  '<div id="toolbar">' +
  [
    "M15 5l-7 7 7 7",
    "M9 5l7 7-7 7",
    "M8 10H4v11h16V10h-4M12 15V2m-4 4 4-4 4 4",
    "M12 7q-4-3-10-1v14q6-2 10 1 4-3 10-1V6q-6-2-10 1v14",
    "M8 8h13v13H8zM5 16H3V3h13v2",
  ]
    .map((d) => path(d, 22))
    .join("") +
  "</div>";
phone(
  "web",
  '<div class="shot">' +
    address +
    '<iframe title="Заказ" id="orderScreen" src="assets/order.html"></iframe>' +
    toolbar +
    "</div>",
);
phone(
  "seller",
  '<div class="shot">' +
    topBar +
    '<iframe title="Бот магазина" id="sellerScreen" src="assets/bot.html"></iframe></div>',
);
sel("#contacts div").insertAdjacentHTML("afterbegin", plane);
sel("#contacts div+div").insertAdjacentHTML(
  "afterbegin",
  path("M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 12h20M12 2q-8 10 0 20 8-10 0-20").replace("1.9", "1.55"),
);
// Camera paths are evaluated from the frame number, independent of playback speed.
function camera(id, t, enter, leave, a, b, x, y, centerY) {
  const zoom = ease(t, a, a + 0.5) - ease(t, b - 0.5, b);
  const z = scale * (1 + 0.6 * zoom);
  const sy = (enter ? 1 - ease(t, enter, enter + 0.4) : 0) - (leave ? ease(t, leave, leave + 0.4) : 0);
  const dx = (195 - x) * z * zoom;
  const dy = 1970 * sy + zoom * (centerY - 1050 + (422 - y) * z);
  style(id, {
    display: Math.abs(sy) === 1 ? "none" : "block",
    transform: "translate(" + dx + "px," + dy + "px) scale(" + z + ")",
  });
}
function frame(i) {
  const sec = i / 30,
    t = (i - 36) / 30;
  editorial(sec, 0, 19.2);
  for (const [j, at] of arrivals.entries()) {
    const u = clamp((t - at) / 0.35);
    const push = arrivals.slice(j + 1).reduce((s, b) => s + ease(t, b + 0.075, b + 0.35), 0);
    const y = 376 + push * 97 - 475 * (1 - u) ** 3;
    style("n" + j, { transform: "translateY(" + y + "px)", visibility: t < at ? "hidden" : "visible" });
  }
  const slide = ease(t, 3.5, 3.85);
  style("chat", { visibility: slide ? "visible" : "hidden", transform: "translateX(" + 100 * (1 - slide) + "%)" });
  style("lock", { visibility: slide === 1 ? "hidden" : "visible" });
  for (const node of document.querySelectorAll("#start .status,#start .handle"))
    node.classList.toggle("light", slide < 0.5);
  touch(t, [[3.4, 275, 421]]);
  camera("start", t, null, 8, 5, 7.6, 183.5, 611, 1010);
  camera("web", t, 8, 12, 9, 11, 195, 136, 785);
  camera("seller", t, 12, null, 12.8, 14.8, 195, 196, 900);
  style("pa", { opacity: 0 });
  if (t >= 5 && t < 7.6) {
    sel("#pa span").textContent = "Бот вашего магазина";
    tip(t, 5, 7.6, el("card").getBoundingClientRect().top - 161);
  } else if (t >= 9 && t < 11) {
    sel("#pa span").textContent = "Ваш сайт";
    tip(t, 9, 11, el("url").getBoundingClientRect().top - 157);
  }
  const lift = ease(t, 15, 15.4);
  style("contacts", {
    opacity: t < 18 ? clamp((t - 15) / 0.25) : 0,
    transform: "translateY(" + (1 - lift) * 140 + "px) scale(" + (1 + 0.15 * lift) + ")",
  });
}
