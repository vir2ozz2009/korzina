// All cues use the same 30 fps clock. Screen coordinates are 390 × 768 CSS pixels.
const sellerStates = ["create", "terms", "choose", "chosen", "enabled", "publish"];
const buyerStates = ["catalog0", "catalog1", "catalog2", "catalog3", "cart"];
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
  [78, 319, 340],
  [132, 90, 505],
  [168, 195, 558],
  [234, 159, 311],
  [252, 159, 311],
  [270, 159, 311],
  [288, 279, 732],
];
function touch(n) {
  ring.remove();
  const event = taps.find(([at]) => n >= at && n - at < 7.2);
  if (!event) return;
  const [at, x, y] = event;
  const age = n - at;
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
function sellerShot(n) {
  const editor = ease(n, 81, 91.5);
  const products = ease(n, 109, 121);
  const summary = ease(n, 146, 158);
  const success = ease(n, 171, 183);
  layer("create", n < 92);
  layer("terms", n >= 81 && n < 171, (1 - editor) * 390, 0);
  layer("choose", n >= 109 && n < 135, 0, 512 * (1 - products));
  layer("chosen", n >= 135 && n < 158, 0, summary * 512);
  layer("enabled", n >= 171);
  layer("veil", n >= 146 && n < 183, 0, 0, summary * (1 - success));
  const gray = 255 - 85 * summary * (1 - success);
  sel("#seller .glass").style.background = "rgb(" + [gray, gray, gray].join(",") + ")";
  layer("publish", n >= 146 && n < 183, 0, (1 - summary + success) * 458);
}
function buyerShot(n) {
  for (let i = 0; i < 4; ++i) show("catalog" + i, n >= [204, 237, 255, 273][i] && n < [237, 255, 273, 302][i]);
  layer("cart", n >= 291, 390 * (1 - ease(n, 291, 301.5)));
}
function scene(n) {
  opening(n);
  const swap = ease(n, 204, 216);
  show("seller", n >= 60 && n < 216);
  show("buyer", n >= 204 && n < 450);
  if (n >= 60 && n < 216) {
    const dy = 1760 * (1 - ease(n, 60, 72)) - 2010 * swap;
    style("seller", { transform: "translateY(" + dy + "px) scale(" + scale + ")" });
    sellerShot(n);
  }
  if (n >= 204 && n < 450) {
    const k = ease(n, 306, 321) - ease(n, 339, 354);
    const dy = 2010 * (1 - swap) - k * (90 + (496 + 54 - 422) * (scale * 1.6));
    style("buyer", { transform: "translateY(" + dy + "px) scale(" + scale * (1 + 0.6 * k) + ")" });
    buyerShot(n);
  }
  touch(n);
}
function caption(n) {
  const hints = [
    [168, 210, "Акцию создаёте вы", "sellerScreen", 338, 319, false],
    [210, 252, "Витрина подскажет сама", "buyerScreen", 59, 172, true],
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
  const end = n >= 450;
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
    node.style.opacity = +(n >= [450, 456, 465, 474][i]);
    if (!i) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 450, 456)) + ")";
  });
}
