// All cues use the same 30 fps clock. Screen coordinates are 390 × 768 CSS pixels.
const sellerStates = ["create", "terms", "review", "choose", "chosen", "buy", "gift", "enabled", "publish"];
const buyerStates = ["catalog0", "catalog1", "catalog2", "suggest", "cart"];
function handset(id, states) {
  phone(
    id,
    '<div class="screen" id="' +
      id +
      'Screen">' +
      states.map((s) => '<img id="' + s + '" src="assets/' + s + '.webp" alt="">').join("") +
      "</div>",
  );
}
handset("seller", sellerStates);
handset("buyer", buyerStates);
el("enabled").insertAdjacentHTML("afterend", '<div id="veil"></div>');
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const taps = [
  [150, 318.875, 340],
  [204, 160.63, 178.5],
  [251, 195, 718],
  [272, 40.1, 178.5],
  [318, 195, 718],
  [345, 140.67, 215.5],
  [397, 90, 505],
  [432, 195, 718],
  [476, 195, 732],
  [579, 195, 558],
  [692, 159, 311],
  [710, 159, 311],
  [734, 279, 732],
  [842, 87.09375, 330],
];
function touch(n) {
  ring.remove();
  const event = taps.find(([at]) => n >= at && n - at < 7.2);
  if (!event) return;
  const [at, x, y] = event;
  const age = n - at;
  const factor = el(n < 668 ? "sellerScreen" : "buyerScreen").getBoundingClientRect().width / 390;
  const d = (120 - 40 * clamp(age / 4.5)) / factor;
  ring.style.borderWidth = (6 * scale) / factor + "px";
  let tx = x,
    ty = y;
  if (at === 842 && n < 845) {
    const view = el("buyerScreen").getBoundingClientRect(),
      crop = el("detail").getBoundingClientRect();
    tx = (crop.x - view.x + (crop.width * x) / 390) / factor;
    ty = (crop.y - view.y + (crop.height * y) / 768) / factor;
  }
  Object.assign(ring.style, {
    left: tx + "px",
    top: 54 + ty + "px",
    width: d + "px",
    height: d + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  sel(n < 668 ? "#seller .glass" : "#buyer .glass").append(ring);
}
function opening(n) {
  show("open", n < 72);
  if (n >= 72) return;
  style("open", { transform: "translateY(" + -1800 * ease(n, 60, 72) + "px)" });
  // Centre the two paid items, then make room for the result.
  const drift = 1 - ease(n, 15, 29);
  const math = el("math").children;
  const offset = drift * (540 - (math[0].offsetLeft + math[2].offsetLeft + math[2].offsetWidth) / 2);
  [...el("math").children].forEach((node, i) => {
    const a = i === 3 ? 22 : 29;
    const f = i > 2 ? ease(n, a, a + 7) : 1;
    node.style.opacity = f;
    node.style.transform = "translate(" + (i > 2 ? 0 : offset) + "px," + 96 * (1 - f) + "px)";
  });
  for (const [id, at, x, y] of [
    ["cupL", 6, -510, 0],
    ["cupR", 18, 510, 0],
    ["cupC", 30, 0, 990],
  ]) {
    const k = (1 - clamp((n - at) / 12)) ** 3;
    style(id, { transform: "translate(" + x * k + "px," + y * k + "px)" });
  }
}
function layer(id, on, x = 0, y = 0, opacity = 1) {
  if (!on) return show(id, false);
  style(id, { display: "block", transform: "translate(" + x + "px," + y + "px)", opacity });
}
el("sellerScreen").insertAdjacentHTML("beforeend", '<div id="sellerFocus"></div><div id="entry"></div>');

// All coordinates are relative to the original captures. A soft mask keeps the action in context.
const focuses = [
  [81, 153, 16, 312, 358, 91, 15],
  [171, 207, 15, 124, 360, 151, 18],
  [221, 254, 12, 578, 366, 169, 19],
  [288, 321, 12, 578, 366, 169, 19],
  [334, 348, 24, 194, 235, 44, 13],
  [361, 427, 13, 470, 364, 67, 16],
  [450, 472, 15, 124, 360, 151, 18],
  [492, 586, 13, 370, 364, 217, 18],
  [600, 660, 12, 260, 366, 73, 16],
];
function sellerShot(n) {
  const editor = ease(n, 153, 163.5);
  const summary = ease(n, 479, 491);
  const success = ease(n, 586, 598);
  const sheet = (a, b) => 1 - ease(n, a, a + 12) + ease(n, b, b + 12);
  layer("create", n < 164);
  layer("terms", n >= 153 && n < 435, (1 - editor) * 390);
  layer("review", n >= 435 && n < 586);
  layer("buy", n >= 207 && n < 266, 0, 253 * sheet(207, 254));
  layer("gift", n >= 275 && n < 333, 0, 253 * sheet(275, 321));
  layer("choose", n >= 348 && n < 400, 0, 512 * (1 - ease(n, 348, 360)));
  layer("chosen", n >= 400 && n < 447, 0, 512 * ease(n, 435, 447));
  layer("enabled", n >= 586);
  layer("veil", n >= 479 && n < 598, 0, 0, summary * (1 - success));
  layer("publish", n >= 479 && n < 598, 0, (1 - summary + success) * 458);
  const gray = 255 - 85 * summary * (1 - success);
  sel("#seller .glass").style.background = "rgb(" + [gray, gray, gray].join(",") + ")";
  // Hold the insertion point for a moment before revealing the typed number.
  const input = (n >= 207 && n < 230) || (n >= 275 && n < 298);
  layer("entry", input, 0, 253 * (1 - ease(n, n < 275 ? 207 : 275, n < 275 ? 219 : 287)));
  const target = focuses.find(([start, end]) => n >= start && n < end);
  if (!target) return show("sellerFocus", false);
  const [start, end, x, y, w, h, radius] = target;
  const opacity = Math.min(clamp((n - start) / 7), clamp((end - n) / 4));
  style("sellerFocus", {
    display: "block",
    left: x + "px",
    top: y + "px",
    width: w + "px",
    height: h + "px",
    borderRadius: radius + "px",
    opacity,
    boxShadow: "0 0 0 1050px rgba(17,17,28,.36),0 2px 14px #14102a26",
  });
}
el("buyerScreen").insertAdjacentHTML("beforeend", '<div id="spotlight"><div id="detail"></div></div>');
function buyerShot(n) {
  for (let i = 0; i < 3; ++i) show("catalog" + i, n >= [204, 237, 255][i] && n < [237, 255, 290][i]);
  layer("suggest", n >= 279 && n < 387, 390 * (1 - ease(n, 279, 289.5)));
  layer("cart", n >= 387);
  // Coordinates measured on the two cart screens. Leave item count and both prices in view.
  const gift = n >= 387;
  const opacity = gift ? ease(n, 390, 406) - ease(n, 456, 469) : ease(n, 305, 317) - ease(n, 384, 387);
  const [x, y, width, height, radius] = gift ? [247, 185, 119, 52, 18] : [18, 278, 296, 83, 15];
  const extra = opacity * (gift ? 0.22 : 0.15);
  // A small magnification of the actual screen crop. The tap follows the button.
  const anchor = gift ? 114 : 10;
  style("detail", {
    left: -x + "px",
    top: -y + "px",
    backgroundImage: "url(assets/" + (gift ? "cart" : "suggest") + ".webp)",
  });
  style("spotlight", {
    transformOrigin: anchor + "px 50%",
    transform: "scale(" + (1 + extra) + ")",
    display: opacity > 0 ? "block" : "none",
    left: x + "px",
    top: y + "px",
    width: width + "px",
    height: height + "px",
    borderRadius: radius + "px",
    boxShadow: "0 0 0 1100px rgba(17,17,28," + opacity * 0.32 + "),0 3px 12px rgba(20,16,42," + opacity * 0.15 + ")",
  });
}
function scene(n) {
  opening(n);
  const b = n - 458;
  const swap = ease(b, 204, 216);
  show("seller", n >= 60 && b < 216);
  show("buyer", b >= 204 && b < 540);
  if (n >= 60 && b < 216) {
    const dy = 1760 * (1 - ease(n, 60, 72)) - 2010 * swap;
    const row = ease(n, 75, 90) - ease(n, 153, 168);
    const fields = ease(n, 211, 227) - ease(n, 250, 266) + ease(n, 279, 295) - ease(n, 317, 333);
    const selection = ease(n, 350, 365) - ease(n, 431, 446);
    const summary = ease(n, 481, 496) - ease(n, 585, 599);
    const zoom = 1 + 0.52 * row + 0.29 * fields + 0.28 * selection + 0.32 * summary;
    const y = dy - 66 * row - 275 * fields - 170 * selection - 65 * summary;
    style("seller", { transform: "translateY(" + y + "px) scale(" + scale * zoom + ")" });
    sellerShot(n);
  }
  if (b >= 204 && b < 540) {
    // Track the hint first, then settle on the green gift badge in the same shot.
    const hint = ease(b, 300, 315);
    const gift = ease(b, 389, 406);
    const reset = ease(b, 465, 480);
    const dy = 2010 * (1 - swap) + (-36 * hint + 55 * gift) * (1 - reset);

    const factor = scale * (1 + (0.6 * hint + 0.075 * gift) * (1 - reset));
    style("buyer", { transform: "translateY(" + dy + "px) scale(" + factor + ")" });
    buyerShot(b);
  }
  touch(n);
}
function caption(n) {
  const hints = [
    [85, 149, "Продавец создает акцию 2+1", "sellerScreen", 103, 312, true],
    [170, 320, "Задаёт условия акции", "sellerScreen", 157, 280, false],
    [353, 427, "Выбирает товар", "sellerScreen", 91, 464, true],
    [503, 586, "Кнопка «Опубликовать»\nсразу запускает акцию", "sellerScreen", 195, 584, false],
    [668, 710, "Витрина подскажет сама", "buyerScreen", 59, 172, true],
  ];
  const h = hints.find(([a, b]) => n >= a && n < b);
  if (!h) return style("pa", { opacity: 0 });
  const [a, b, text, screen, x, y, above] = h;
  const r = el(screen).getBoundingClientRect();
  const factor = r.width / 390;
  const entry = clamp((n - a) / 7.5);
  sel("#pa span").textContent = text;
  el("pa").classList.toggle("above", above);
  const w = el("pa").offsetWidth;
  const xTip = r.left + x * factor;
  const left = Math.max(xTip - w + 62, Math.min(540 - w / 2, xTip - 62));
  el("pa").style.setProperty("--tip", xTip - left + "px");
  style("pa", {
    left: left + "px",
    top: r.top + y * factor + (above ? -158 : 34) + "px",
    opacity: Math.min(entry, clamp((b - n) / 6)),
    transform: "scale(" + (0.92 + 0.08 * entry) + ")",
  });
}
function frame(n) {
  const end = n >= 998;
  const phase = 50 + 3.6 * Math.sin((Math.PI * n) / 180);
  style("ground", {
    background: end ? "linear-gradient(#ff004d,#ff7a1a)" : "linear-gradient(#ff8fa3,#ffaa97 " + phase + "%,#ffc48a)",
  });
  show("scene", !end);
  if (!end) scene(n);
  else ring.remove();
  caption(n);
  style("end", { opacity: +end });
  [...el("end").children].forEach((node, i) => {
    node.style.opacity = +(n >= [998, 1004, 1013, 1022][i]);
    if (!i) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 998, 1004)) + ")";
  });
}
