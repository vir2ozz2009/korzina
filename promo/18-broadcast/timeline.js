// One timeline in integer frame numbers, 30 frames per second.
const img = (name, kind = "") => '<img id="' + name + '" class="' + kind + '" alt="" src="assets/' + name + '.webp">';
const series = Array.from({ length: 20 }, (_, i) => "type" + i);
phone(
  "seller",
  '<div id="viewport">' +
    ["blank", "photo", "confirm", "history"].map((k) => img(k)).join("") +
    series.map((k) => img(k, "typing")).join("") +
    '<i id="caret"></i></div>',
);
const pin = path("M7 17 18 6M7 6h11v11", 15);
const chat = `<div class="chat"><header><div class="back">${path("M15 5l-7 7 7 7", 30)}</div>
<b>Лавка у Марины</b><small>@marina_lavka_bot</small><img alt="" src="assets/mark.png"></header>
<div id="note">
 <div class="message"><img src="assets/strawberry.webp" alt=""><span>Клубника уже здесь!</span><time>9:41</time></div>
 <div class="actions"><div>Открыть магазин${pin}</div></div>
</div>
<div class="composer"><div class="menu">Меню</div>${path("M8 12l7-7q5-3 6 1q1 2-2 5l-8 8q-6 6-9 0q-2-4 2-8l9-9M7 15l9-9")}<div>Сообщение</div>${path("M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 10a7 7 0 0 0 14 0M12 17v5")}</div></div>`;
phone(
  "buyer",
  chat + '<div id="veil"></div><div id="shop">' + img("sets") + img("added") + img("collapsed") + "</div>",
);
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const caretX = [
  44, 55.25, 64.76, 73.92, 83.59, 93.35, 103.15, 112.26, 121.44, 125.47, 134.89, 148.43, 157.56, 161.58, 169.76, 180.08,
  189.25, 198.57, 207.84, 212.98,
];
const taps = [
  [12, 152, 373],
  [90, 76, 171],
  [132, 195, 720],
  [144, 276.5, 429.5],
  [270, 184, 660],
  [318, 159, 550.78125],
];
function touches(n) {
  ring.remove();
  const event = taps.find(([at]) => n >= at && n - at < 7.2);
  if (!event) return;
  const [at, x, y] = event,
    age = n - at;
  const d = (120 - 40 * clamp(age / 4.5)) / scale;
  Object.assign(ring.style, {
    left: x + "px",
    top: 54 + y + "px",
    width: d + "px",
    height: d + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  sel(n < 210 ? "#seller .glass" : "#buyer .glass").append(ring);
}
function form(n) {
  // Draw the live field (including its counter) using a clip captured for each character.
  const typing = n >= 15 && n < 93;
  const count = Math.min(19, Math.max(0, Math.floor((n - 30) / 2.5)));
  show("blank", n < 93 || n >= 147);
  series.forEach((name, i) => show(name, typing && count === i));
  style("caret", {
    display: typing && (n - 15) % 16 < 10 ? "block" : "none",
    top: "361px",
    left: caretX[count] + "px",
    height: "22px",
  });
  show("photo", n >= 93 && n < 135);
  show("confirm", n >= 135 && n < 147);
  el("seller").classList.toggle("dim", n >= 135 && n < 147);
  // The real composer clears, then scrolls to the new item beneath the fixed header.
  const scroll = 324 * ease(n, 147, 156);
  show("history", n >= 147);
  style("history", {
    transform: "translateY(" + (324 - scroll) + "px)",
    clipPath: "inset(" + Math.max(68, scroll - 256) + "px 0 78px)",
  });
  style("blank", {
    transform: "translateY(" + -scroll + "px)",
    clipPath: scroll ? "inset(" + (68 + scroll) + "px 0 0px)" : "none",
  });
  show("chrome", n >= 147);
}
el("viewport").insertAdjacentHTML(
  "beforeend",
  '<img id="chrome" src="assets/history.webp" alt="" style="clip-path:polygon(0 0,100% 0,100% 100%,0 100%,0 690px,100% 690px,100% 68px,0 68px)">',
);
function telegram(n) {
  show("note", n >= 222);
  sel(".actions div").style.background = n >= 273 ? "#173a36ce" : "#25524d99";
  const open = ease(n, 282, 294);
  style("veil", { opacity: open });
  style("shop", { transform: "translateY(" + 801 * (1 - open) + "px)" });
  show("sets", n < 321);
  show("added", n >= 321 && n < 381);
  show("collapsed", n >= 381);
}
function frame(n) {
  const end = n >= 390;
  const phase = 50 + 3.6 * Math.sin((Math.PI * n) / 180);
  style("ground", {
    background: end ? "linear-gradient(#ff004d,#ff7a1a)" : "linear-gradient(#8ea2ff,#bb9fff " + phase + "%,#e79bff)",
  });
  show("scene", !end);
  show("seller", n < 222);
  show("buyer", n >= 210 && n < 390);
  const zoom = ease(n, 156, 171) - ease(n, 183, 198);
  const swap = ease(n, 210, 222);
  style("seller", {
    transform:
      "translate(" + 1 * zoom + "px," + (-244 * zoom - 1890 * swap) + "px) scale(" + scale * (1 + 0.6 * zoom) + ")",
  });
  style("buyer", { transform: "translateY(" + 1890 * (1 - swap) + "px) scale(" + scale + ")" });
  if (n < 222) form(n);
  if (n >= 210 && n < 390) telegram(n);
  touches(n);
  const pop = clamp((n - 222) / 7.5);
  style("pa", {
    opacity: Math.min(pop, clamp((270 - n) / 6)),
    transform: "translateX(-50%) scale(" + (0.92 + 0.08 * pop) + ")",
  });
  if (n >= 222 && n < 270) style("pa", { top: el("note").getBoundingClientRect().top - 157 + "px" });
  style("end", { opacity: +end });
  [...el("end").children].forEach((node, i) => {
    node.style.opacity = +(n >= [390, 396, 405, 414][i]);
    if (!i) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 390, 396)) + ")";
  });
}
