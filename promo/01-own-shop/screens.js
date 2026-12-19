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
  '<div class="mini"><div class="panel telegram">Закрыть<strong>Лавка у Марины</strong>' +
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
const shot = (id) =>
  '<div class="shot" id="' +
  id +
  '"><img src="frames/' +
  id +
  '.png">' +
  (id === "seller" ? "" : topBar) +
  "</div>";
const image = (id, x = 0, y = 0) =>
  '<img src="demo/' + id + '.webp" style="left:' + x + "px;top:" + y + 'px">';
function shelf(header, y, levels) {
  return (
    '<div id="shop" class="shot"><div class="catalog">' +
    header +
    image("goods", 0, y) +
    levels
      .map(
        ([id, x, cy, sx, sy]) =>
          '<div class="qty" id="' +
          id +
          '" style="left:' +
          (x - 90) +
          "px;top:" +
          (cy - 22) +
          'px"><img src="frames/' +
          id +
          '.png" style="left:' +
          (90 - sx) +
          "px;top:" +
          (22 - sy) +
          'px"></div>',
      )
      .join("") +
    '<img class="control" src="demo/search.webp"><div id="basket">' +
    image("cart") +
    levels.map(([id]) => '<img class="price" id="sum' + id + '" src="frames/' + id + '.png">').join("") +
    '</div><div id="copy" class="fly"></div></div>' +
    topBar +
    "</div>"
  );
}
function flight(t, events) {
  let bump = 0;
  show("copy", false);
  for (const [at, id, x, y, sourceY] of events) {
    const dt = t - at;
    show(id, dt >= 0.0999);
    show("sum" + id, dt >= 0.4999);
    if (dt >= 0.1 - 1e-6 && dt < 0.5) {
      const u = clamp((dt - 0.1) / 0.4),
        cx = x + 88.5,
        cy = y + 151.5;
      show("copy", true);
      style("copy", {
        left: x + "px",
        top: y + "px",
        backgroundPosition: -x + "px " + -sourceY + "px",
        transform:
          "translate(" +
          ((279 - cx) * u + Math.sin(Math.PI * u) * (cx > 195 ? -83 : 45)) +
          "px," +
          ((704 - cy) * u - 127 * Math.sin(Math.PI * u)) +
          "px) scale(" +
          (1 - 0.93 * u) +
          ")",
        opacity: clamp((1 - u) * 6),
      });
    }
    bump += 0.08 * (ease(dt, 0.46, 0.54) - ease(dt, 0.54, 0.63));
  }
  style("basket", { transform: "scale(" + (1 + bump) + ")" });
}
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
    sel(".glass").append(ring);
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
  const stops = titleAt && !fin ? ["#ff8fa3", "#ffaa97", "#ffc48a"] : ["#ff004d", "#ff3d33", "#ff7a1a"];
  style("ground", {
    background: "linear-gradient(" + stops[0] + "," + stops[1] + " " + mid + "%," + stops[2] + ")",
  });
  style("end", { opacity: +fin });
  [...el("end").children].forEach((o, i) => {
    o.style.opacity = +(sec + 1e-6 >= endAt + [0, 0.2, 0.5, 0.8][i]);
    if (!i) o.style.transform = "scale(" + (0.8 + 0.2 * ease(sec, endAt, endAt + 0.2)) + ")";
  });
}
const people = [
  ["Анна", "#8651d0"],
  ["Олег", "#1682cc"],
  ["Ира", "#078779"],
  ["Сергей", "#db6423"],
];
const messages = [
  "Сколько стоит хлеб?",
  "А круассаны есть?",
  "Куда перевести?",
  "Можно к 19:00?",
  "И молоко добавьте",
  "А хлеб есть?",
  "Куда платить?",
  "К 19:00?",
  "А молоко?",
  "Сколько стоит?",
  "Куда платить?",
  "Можно к 19?",
  "И хлеб",
  "Круассаны?",
  "Сколько?",
  "К 19:00?",
  "И молоко",
  "Сколько стоит?",
  "Хлеб есть?",
  "Куда платить?",
  "К 19:00?",
  "И молоко",
  "А круассаны?",
];
const arrivals = messages.map((_, i) => (i < 5 ? 0.2 + 0.5 * i : 2.4 + 0.04 * (i - 5)));
const mark = '<img src="frames/mark.png">';
const bubbles = messages
  .map((text, i) => {
    const [name, color] = people[i % 4];
    return (
      '<div class="bubble" style="--from:' +
      color +
      '"><div class="avatar">' +
      name[0] +
      '</div><div class="text"><b>' +
      name +
      "</b>" +
      text +
      "<time>9:41</time></div></div>"
    );
  })
  .join("");
const chat =
  '<div class="chat"><header><div class="back">' +
  path("M15 5l-7 7 7 7") +
  '<div id="count"></div></div><b>Лавка у Марины</b>' +
  mark +
  '</header><div id="stream">' +
  bubbles +
  '</div><div class="composer">' +
  path("M8 12l7-7q5-3 6 1q1 2-2 5l-8 8q-6 6-9 0q-2-4 2-8l9-9M7 15l9-9") +
  "<div>Сообщение</div>" +
  path("M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 10a7 7 0 0 0 14 0M12 17v5") +
  "</div></div>";
const card = '<div id="card"><b>' + mark + 'Лавка у Марины</b><div class="open">Открыть магазин</div></div>';
const bill =
  '<div id="bill">' +
  mark +
  "<div><b>Новый заказ №1042</b><strong>450 ₽</strong><span> · Анна</span></div></div>";
const header =
  image("shop") + image("col", 0, 50) + [0, 1, 2, 3].map((i) => image("col" + i, 12 + i * 111, 102)).join("");
const storefront = shelf(header, 282, [
  ["first", 159, 485, ...targets.shop],
  ["both", 348, 485, ...targets.first],
]);
phone(
  "mobile",
  chat + card + bill + '<div id="expand">' + storefront + shot("cart") + shot("seller") + "</div>",
);
sel("#shop .mini").insertAdjacentHTML(
  "beforeend",
  '<div class="panel web">' +
    path("M8 10V6a4 4 0 0 1 8 0v4M6 10h12v10H6Z", 15) +
    "marina.korzina.app" +
    path("M19 10a7 7 0 1 0 0 5M19 4v6h-6", 18) +
    "</div>",
);
const rows = [...document.querySelectorAll(".bubble")];
