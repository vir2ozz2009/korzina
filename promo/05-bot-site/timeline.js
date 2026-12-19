const pin = path("M7 17 18 6M7 6h11v11", 16);
const chat =
  '<div class="chat" id="chat"><header><div class="back">' +
  path("M15 5l-7 7 7 7", 30) +
  '</div><b>Лавка у Марины</b><small>бот</small><img alt="" src="assets/mark.png"></header>' +
  '<div id="begin"><div>Начать</div></div><div id="messages">' +
  '<div id="welcome" class="bubble"><div class="content">Откройте витрину магазина<time>9:41</time></div><div class="action">Открыть витрину' +
  pin +
  "</div></div>" +
  '<div id="orderNote" class="bubble"><div class="content">Лавка у Марины<br>Заказ №1042<br><b>Заказ оформлен</b><br>290 ₽ · Не оплачен<br>Сегодня, 19 декабря · <span>19:00–20:00 · Доставка</span><br>ул. Садовая, 12<time>9:41</time></div><div class="action">Открыть заказ' +
  pin +
  "</div></div></div>" +
  '<div id="compose" class="composer"><div class="menu">Меню</div>' +
  path("M8 12l7-7q5-3 6 1q1 2-2 5l-8 8q-6 6-9 0q-2-4 2-8l9-9M7 15l9-9") +
  "<div>Сообщение</div>" +
  path("M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 10a7 7 0 0 0 14 0M12 17v5") +
  "</div></div>";
const web =
  '<div class="mini" id="browser"><div id="webBar" class="panel web">' +
  path("M8 10V6a4 4 0 0 1 8 0v4M6 10h12v10H6Z", 15) +
  "marina.korzina.app" +
  path("M19 10a7 7 0 1 0 0 5M19 4v6h-6", 18) +
  "</div></div>";
const img = (name, x = 0, y = 0) =>
  '<img alt="" src="assets/demo/' + name + '.webp" style="left:' + x + "px;top:" + y + 'px">';
const shelf =
  '<div id="stock" class="catalog">' +
  img("shop") +
  img("col", 0, 50) +
  [0, 1, 2, 3].map((i) => img("col" + i, 12 + 111 * i, 102)).join("") +
  img("goods", 0, 282) +
  [290, 160]
    .map(
      (p, i) =>
        '<img class="step" alt="" id="step' +
        p +
        '" style="left:' +
        (69 + 189 * i) +
        'px" src="assets/demo/step' +
        p +
        '.webp">',
    )
    .join("") +
  '<img class="control" alt="" src="assets/demo/search.webp"><div id="basket">' +
  img("cart") +
  [290, 160].map((p) => '<img alt="" id="sum' + p + '" src="assets/demo/total' + p + '.webp">').join("") +
  "</div></div>";
const result =
  '<div id="checkout">' +
  ["cart1042", "done1042", "cart1043", "done1043"]
    .map((id) => '<img id="' + id + '" alt="" src="assets/checkout/' + id + '.webp">')
    .join("") +
  "</div>";
phone(
  "mobile",
  chat + '<div class="shot" id="appView"><div id="tgBar">' + topBar + "</div>" + web + shelf + result + "</div>",
);
el("device").append(el("mobile"));
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const cues = [
  [324, 195, 790],
  [360, 195, 721],
  [384, 159, 573],
  [409, 279, 792],
  [425, 195, 786],
  [720, 348, 573],
  [736, 279, 792],
  [752, 195, 786],
];
function touch(i) {
  ring.remove();
  for (const [at, x, y] of cues) {
    const d = (i - at) / 30;
    if (d < 0 || d >= 0.24) continue;
    const w = (120 - 40 * clamp(d / 0.15)) / scale;
    Object.assign(ring.style, {
      left: x + "px",
      top: y + "px",
      width: w + "px",
      height: w + "px",
      opacity: 0.6 * clamp((0.24 - d) / 0.09),
    });
    sel(".glass").append(ring);
  }
}
function content(i, t) {
  const site = t >= 19;
  show("begin", i < 327);
  style("compose", { display: i >= 327 ? "flex" : "none" });
  show("welcome", i >= 336);
  show("orderNote", i >= 456);
  style("welcome", { marginBottom: i >= 456 ? "109px" : "0" });
  const sheet = site ? 1 : ease(t, 10.9, 11.3) - ease(t, 14, 14.4);
  style("appView", {
    transform: "translateY(" + (1 - sheet) * 100 + "%)",
    visibility: sheet ? "visible" : "hidden",
    borderRadius: sheet && sheet < 1 ? "30px 30px 0 0" : "0",
  });
  show("tgBar", !site);
  show("browser", site);
  show("stock", i < 412 || (site && (i < 739 || i >= 786)));
  for (const [cost, on] of [
    [290, i >= 387 && i < 412],
    [160, i >= 723 && i < 739],
  ]) {
    show("step" + cost, on);
    show("sum" + cost, on);
  }
  for (const [id, start, stop] of [
    ["cart1042", 412, 428],
    ["done1042", 428, 468],
    ["cart1043", 739, 755],
    ["done1043", 755, 786],
  ])
    show(id, i >= start && i < stop);
  touch(i);
}
function captions(i, t) {
  style("pa", { opacity: 0 });
  for (const [a, b, id, copy, above] of [
    [5, 6.6, "siteCard", "Ваше название в адресе", false],
    [14.6, 16.2, "orderNote", "Бот работает за вас", true],
    [21, 22.6, "webBar", "Сайт тоже принимает заказы", true],
  ]) {
    if (t < a || t >= b) continue;
    el("pa").classList.toggle("above", above);
    sel("#pa span").textContent = copy;
    const rect = el(id).getBoundingClientRect();
    const u = clamp((t - a) / 0.25);
    style("pa", {
      top: (above ? rect.top - 158 : rect.bottom + 34) + "px",
      opacity: Math.min(u, clamp((b - t) / 0.2)),
      transform: "translateX(-50%) scale(" + (0.92 + 0.08 * u) + ")",
    });
  }
  const second = t > 22,
    at = second ? 25.2 : 15.4,
    off = second ? 27 : 17.2;
  const lift = ease(t, at, at + 0.4) - ease(t, off, off + 0.4);
  const exit = ease(t, off, off + 0.4);
  sel("#sellerAlert span").textContent = second ? "Вам: новый заказ №1043 · 160 ₽" : "Вам: новый заказ №1042 · 290 ₽";
  style("sellerAlert", {
    opacity: Math.min(clamp((t - at) / 0.23), clamp((off + 0.4 - t) / 0.25)),
    transform: "translateY(" + (178 * (1 - lift) - 545 * exit) + "px) scale(" + (1 + 0.15 * lift) + ")",
  });
}
function frame(i) {
  const sec = i / 30,
    t = (i - 36) / 30,
    fin = i >= 876;
  const blur = 1 - clamp((sec - 0.95) / 0.25),
    up = clamp((sec - 0.9) / 0.2);
  style("scene", {
    display: fin ? "none" : "block",
    filter: blur ? "blur(" + 31 * blur + "px) brightness(" + (1 - 0.45 * blur) + ")" : "none",
  });
  style("title", {
    opacity: Math.min(clamp((sec - 0.12) / 0.3), 1 - up),
    transform: "translateY(calc(-50% - " + up * 60 + "px))",
  });
  const phase = 50 + 3.6 * Math.sin((Math.PI * sec) / 6);
  style("ground", {
    background: fin ? "linear-gradient(#ff004d,#ff7a1a)" : "linear-gradient(#8ea2ff,#bb9fff " + phase + "%,#e79bff)",
  });
  landing(t);
  content(i, t);
  captions(i, t);
  style("end", { opacity: +fin });
  [...el("end").children].forEach((o, j) => {
    o.style.opacity = +(i >= [876, 882, 891, 900][j]);
    if (!j) o.style.transform = "scale(" + (0.8 + 0.2 * ease(i, 876, 882)) + ")";
  });
}
