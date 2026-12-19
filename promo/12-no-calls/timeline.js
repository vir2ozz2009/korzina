// 30 fps. The 36-frame title after the call shifts all subsequent cues by 1.2 s.
const receiver =
  '<svg width="39" height="39" viewBox="0 0 24 24" fill="currentColor"><path d="M6.5 1.7c.9-.1 1.45.27 1.72 1.13l1.22 4.11c.24.86.13 1.42-.52 2.05l-1.75 1.6c1.28 2.72 3.44 4.89 6.22 6.23l1.58-1.72c.65-.69 1.26-.85 2.12-.55l4.02 1.28c.91.28 1.27.75 1.18 1.68l-.19 2.46c-.06 1.26-1.04 2.31-2.34 2.34C10.3 22.62 1.25 13.67 1.7 4.23 1.76 3 2.68 1.99 3.96 1.9z"/></svg>';
phone(
  "call",
  `<div id="callScreen">
  <div id="face">А</div><h1>Анна</h1><small>мобильный</small>
  <div class="icons minor"><div>${path("M5 19a9 9 0 1 1 14 0M12 7v6l3 1M2 5l3-3M19 2l3 3M7 21l-1 1M17 21l1 1", 29)}Напомнить</div>
  <div>${path("M12 3c13 0 13 16 0 16h-1l-6 3 1-5C-1 12 3 3 12 3z", 29)}Сообщение</div></div>
  <div class="icons"><div id="decline"><i>${receiver}</i>Отклонить</div><div><i>${receiver}</i>Принять</div></div>
</div>`,
);
const img = (id, name = id, cls = "") => `<img id="${id}" class="${cls}" alt="" src="assets/${name}.webp">`;
const screen = (id, html) => `<div id="${id}" class="screen">${html}</div>`;
const stages = ["draft", "sent", "menu", "picker"];
phone("pack", screen("orders", '<div id="cover"></div>' + stages.map((s) => img(s)).join("")));
phone(
  "notice",
  `<div id="lock"><i class="wave violet"></i><i class="wave sky"></i><i class="wave indigo"></i>
  <div class="key">${path("M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 15v2", 25)}</div><div id="clock">9:41</div>
  <div id="alerts"><div class="alert"><img src="assets/mark.webp" alt=""><div><strong>Лавка у Марины</strong><span>Магазин предлагает замену</span></div><small>сейчас</small></div></div>
  <div class="quick" id="lamp">${path("M7 2h10v5l-3 4v10h-4V11L7 7zM7 6h10M12 13v2", 24)}</div>
  <div class="quick" id="camera">${path("M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0", 26)}</div></div>
  ${screen("orderLayer", ["proposal", "pending", "accepted"].map((s) => img(s)).join(""))}`,
);
const roles = ["seller", "buyer"];
for (const id of roles) {
  const chat = [0, 1, 2].map((i) => img(id + i, id + i, "upper")).join("") + img(id + "Foot", id + "0", "lower");
  phone(
    id,
    screen(
      id + "Chat",
      chat + (id === "seller" ? '<div id="reply">' + img("letters", "type") + '<div id="caret"></div></div>' : ""),
    ),
  );
  el(id).classList.add("pair");
}
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const taps = [
  [24, "call", 94, 689.5],
  [126, "pack", 195, 776],
  [162, "pack", 82, 709.5],
  [198, "pack", 195, 658],
  [306, "notice", 200, 339],
  [348, "notice", 274.5, 284.1],
];
function touches(n) {
  ring.remove();
  const event = taps.find(([at]) => at <= n && n < at + 7.2);
  if (!event) return;
  const [at, id, x, y] = event,
    age = n - at,
    d = (120 - 40 * clamp(age / 4.5)) / scale;
  Object.assign(ring.style, {
    left: x + "px",
    top: y + "px",
    width: d + "px",
    height: d + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  sel("#" + id + " .glass").append(ring);
}
function position(id, y, z = scale, x = 0) {
  style(id, { transform: `translate(${x}px,${y}px) scale(${z})` });
}
function call(n) {
  const fade = 1 - ease(n, 27, 36);
  style("callScreen", { opacity: fade });
  for (let s of [".status", ".handle"]) sel("#call " + s).style.opacity = fade;
  const blur = n < 60 ? 0 : 1 - ease(n, 88.5, 96);
  style("call", { filter: blur ? `blur(${14 * blur}px) brightness(${1 - 0.45 * blur})` : "none" });
  position("call", -1870 * ease(n, 96, 108));
}
function assembly(n) {
  position("pack", 1730 * (1 - ease(n, 96, 108)) - 1860 * ease(n, 270, 282));
  // Two alternatives share the same bottom sheet. Compress the quantity confirmation
  // into the edit between the picker and the quoted order.
  show("cover", n < 177);
  style("cover", {
    background:
      n < 165 ? "linear-gradient(#aaa 0 80%,#fff 81%)" : "linear-gradient(rgba(0,0,0,.33) 0 96.92%,white 96.92%)",
    zIndex: 1,
    opacity: 1 - ease(n, 165, 177),
  });
  show("menu", n < 165);
  const choose = ease(n, 129, 141),
    close = ease(n, 165, 177);
  style("picker", {
    display: n >= 129 && n < 177 ? "block" : "none",
    clipPath: "inset(498px 0 0 round 24px 24px 0 0)",
    transform: `translateY(${(1 - choose + close) * 270}px)`,
  });
  if (n >= 141 && n < 165) {
    style("menu", { clipPath: "inset(0 0 192px)", opacity: 1 - close });
  } else style("menu", { clipPath: "none", opacity: 1 });
  show("draft", n >= 165 && n < 201);
  show("sent", n >= 201);
  el("menu").style.zIndex = 1;
  el("picker").style.zIndex = 2;
}
function order(n) {
  const z = ease(n, 366, 381) - ease(n, 411, 426);
  position("notice", 1800 * (1 - ease(n, 273, 285)) - 1890 * ease(n, 452, 464) - 438 * z, scale * (1 + 0.6 * z), 6 * z);
  const a = ease(n, 284, 290);
  style("alerts", { opacity: a, transform: `translateY(${(a - 1) * 17}px)` });
  const open = ease(n, 309, 319.5);
  style("orderLayer", { transform: "translateX(" + (1 - open) * 100 + "%)" });
  style("notice", { color: open > 0.55 ? "#13141a" : "white" });
  show("proposal", n < 351);
  show("pending", n >= 351 && n < 360);
  show("accepted", n >= 360);
}
const cursorX = [
  87.88, 98.67, 104.43, 109.49, 120.82, 132.57, 144, 154.81, 165.97, 175.52, 186.67, 201.57, 206.63, 217.19, 222.26,
  230.14, 242.11, 247.87, 260.13, 272.39,
];
const pairScale = 1180 / 970;
function chat(n) {
  const y = 1630 * (1 - ease(n, 456, 468));
  for (const [index, id] of roles.entries()) {
    position(id, y, pairScale, (index ? 1 : -1) * (208 * pairScale + 20));
    const state = n < 474 ? 0 : n < (index ? 558 : 552) ? 1 : 2;
    for (let i = 0; i < 3; i++) show(id + i, state === i);
  }
  const count = Math.min(20, Math.floor(((n - 516) * 20) / 30) + 1);
  show("reply", n >= 516 && n < 552);
  if (n >= 516 && n < 552) {
    style("letters", { top: (1 - count) * 64 + "px" });
    style("caret", { left: cursorX[count - 1] + "px", opacity: +((n - 516) % 22 < 15) });
  }
}
function captions(n) {
  const title = clamp((n - 63.6) / 9) * clamp((93 - n) / 6);
  style("title", { opacity: title, transform: "translateY(calc(-50% - " + 60 * ease(n, 87, 93) + "px))" });
  const change = n >= 348 && n < 396,
    dialog = n >= 474 && n < 558;
  if (!change && !dialog) {
    style("pa", { opacity: 0 });
    return;
  }
  const [from, to, text, anchorX, anchorY, center, above] = change
    ? [348, 396, "Замена — одно касание", 274.5, 306.1, 540, false]
    : [474, 558, "Чат прямо в заказе", 225, 239.4, 666, true];
  const enter = clamp((n - from) / 7.5);
  sel("#pa span").textContent = text;
  el("pa").classList.toggle("above", above);
  const box = sel(change ? "#notice .glass" : "#buyer .glass").getBoundingClientRect();
  const k = box.width / 390;
  const left = center - el("pa").offsetWidth / 2;
  el("pa").style.setProperty("--tip", box.left + anchorX * k - left + "px");
  style("pa", {
    left: center + "px",
    top: box.top + anchorY * k + (above ? -158 : 34) + "px",
    opacity: Math.min(enter, clamp((to - n) / 6)),
    transform: "translateX(-50%) scale(" + (0.92 + 0.08 * enter) + ")",
  });
}
function frame(n) {
  const end = n >= 696;
  const phase = 50 + 3.6 * Math.sin((Math.PI * n) / 180);
  style("ground", {
    background: end ? "linear-gradient(#ff004d,#ff7a1a)" : `linear-gradient(#7fd6c2,#b9dc9e ${phase}%,#f3e27a)`,
  });
  show("scene", !end);
  show("call", n < 108);
  show("pack", n >= 96 && n < 282);
  show("notice", n >= 273 && n < 464);
  for (const id of roles) show(id, n >= 456 && !end);
  if (n < 108) call(n);
  if (n >= 96 && n < 282) assembly(n);
  if (n >= 273 && n < 464) order(n);
  if (n >= 456 && !end) chat(n);
  touches(n);
  captions(n);
  style("end", { opacity: +end });
  [...el("end").children].forEach((child, i) => {
    child.style.opacity = +(n >= [696, 702, 711, 720][i]);
    if (!i) child.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 696, 702)) + ")";
  });
}
