// The frame number is the single time base for the camera, interface, and music.
const products = [
  ["bread", "Хлеб на<br>закваске"],
  ["milk", "Молоко<br>3,2%"],
  ["granola", "Гранола"],
];
const goods = products
  .map(
    ([key, label]) =>
      '<figure><img src="assets/' + key + '.jpg" alt=""><figcaption>' + label + "</figcaption></figure>",
  )
  .join("");
el("weeks").innerHTML = [5, 12, 19]
  .map(
    (d, i) =>
      '<article class="week" id="week' +
      i +
      '"><h2>Пт, ' +
      d +
      ' дек</h2><div class="goods">' +
      goods +
      "</div></article>",
  )
  .join("");
const screens = ["list", "details", "cart", "regular", "selected"];
function layer(id) {
  return '<img alt="" id="' + id + '" src="assets/' + id + '.webp">';
}
phone(
  "device",
  '<div id="viewport">' +
    screens.map(layer).join("") +
    '<div id="pan"><img id="upper" alt="" src="assets/cart.webp"><img id="lower" alt="" src="assets/regular.webp"></div></div>' +
    '<div id="dim"></div><div id="sheet">' +
    ["repeat", "sheet14", "sheet7"].map(layer).join("") +
    "</div>",
);
phone("shop", '<div id="selling">' + layer("seller") + "</div>");
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const taps = [
  [150, 105, 180],
  [181, 195, 730],
  [211, 195, 726],
  [307, 350, 622],
  [348, 49, 512],
  [402, 195, 726],
];
function touch(n) {
  ring.remove();
  const event = taps.find(([start]) => n >= start && n - start < 7.2);
  if (!event) return;
  const [start, x, y] = event,
    age = n - start;
  const d = (120 - 40 * clamp(age / 4.5)) / scale;
  Object.assign(ring.style, {
    left: x + "px",
    top: y + 54 + "px",
    width: d + "px",
    height: d + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  sel(".glass").append(ring);
}
function opening(n) {
  // Formula B has no phone yet. Blur only the three cards under the title.
  const blur = ease(n, 90, 93.6) - ease(n, 118.5, 126);
  style("weeks", {
    display: n < 138 ? "flex" : "none",
    transform: "translateY(" + -1860 * ease(n, 126, 138) + "px)",
    filter: blur > 0 ? "blur(" + 24 * blur + "px) brightness(" + (1 - 0.45 * blur) + ")" : "none",
  });
  for (let i = 0; i < 3; i++) {
    const a = 6 + i * 18;
    style("week" + i, { transform: "translateX(" + -1060 * (1 - ease(n, a, a + 12)) + "px)" });
  }
  style("tk", {
    opacity: clamp((n - 93.6) / 9) - clamp((n - 117) / 6),
    transform: "translateY(calc(-50% - " + 60 * ease(n, 117, 123) + "px))",
  });
}
function camera(n) {
  const focus = (a, b) => ease(n, a, a + 15) - ease(n, b - 15, b);
  const items = focus(225, 279),
    recurring = focus(414, 450),
    order = focus(474, 528);
  const zoom = scale * (1 + 0.6 * (items + recurring + order));
  const incoming = 1 - ease(n, 126, 138);
  const outgoing = ease(n, 450, 462);
  const dy = incoming * 1930 - outgoing * 1930 - 24 * items - 626 * recurring;
  style("shop", {
    display: n >= 450 && n < 546 ? "block" : "none",
    transform: "translateY(" + (1930 * (1 - outgoing) - 170 * order) + "px) scale(" + zoom + ")",
  });
  style("device", {
    display: n >= 126 && n < 462 ? "block" : "none",
    transform: "translateY(" + dy + "px) scale(" + zoom + ")",
  });
}
function shot(n) {
  const state = n >= 405 ? "selected" : n >= 295 ? "regular" : n >= 214 ? "cart" : n >= 153 ? "details" : "list";
  const old = state === "details" && n < 164 ? "list" : state === "cart" && n < 225 ? "details" : null;
  const progress = old ? ease(n, state === "details" ? 153 : 214, state === "details" ? 163.5 : 224.5) : 1;
  for (const id of screens) {
    style(id, {
      display: id === state || id === old ? "block" : "none",
      transform: "translateX(" + (id === state ? 100 * (1 - progress) : 0) + "%)",
      zIndex: id === state ? "2" : "0",
    });
  }
  // Scroll the same cart under the fixed header and footer to reach the checkbox.
  const travel = 185 * ease(n, 279, 295);
  show("pan", n > 279 && n < 295);
  style("upper", { transform: "translateY(" + (-72 - travel) + "px)" });
  style("lower", { transform: "translateY(" + (113 - travel) + "px)" });
  const repeat = n >= 184 && n < 225;
  const lift = repeat ? ease(n, 184, 196) : ease(n, 310, 322) - ease(n, 405, 417);
  const name = repeat ? "repeat" : n < 351 ? "sheet14" : "sheet7";
  const top = repeat ? 396 : 404;
  // The new cart slides over the completed repeat sheet.
  const cut = repeat && n >= 214 ? 100 * progress : 0;
  style("dim", { opacity: lift, clipPath: "inset(0 " + cut + "% 0 0)" });
  style("sheet", {
    display: lift > 0 ? "block" : "none",
    transform: "translateY(" + (790 - top) * (1 - lift) + "px)",
    clipPath: "inset(" + top + "px " + cut + "% 0 0 round 24px 24px 0 0)",
  });
  for (const id of ["repeat", "sheet14", "sheet7"]) show(id, id === name);
  sel(".glass").style.background =
    state === "list" || state === "details" ? "linear-gradient(white 10%,#f3f3f3 15%)" : "#f3f3f3";
  touch(n);
}
const hints = [
  [225, 279, "Повтор без поиска", 195, 529, false],
  [414, 450, "Напоминание в Telegram", 195, 584, true],
];
function caption(n) {
  const hint = hints.find(([from, to]) => n >= from && n < to);
  if (!hint) {
    style("pa", { opacity: 0 });
    return;
  }
  const [from, to, label, x, y, above] = hint;
  const r = el("viewport").getBoundingClientRect(),
    factor = r.width / 390;
  const fade = clamp((n - from) / 7.5);
  sel("#pa span").textContent = label;
  el("pa").classList.toggle("above", above);
  const left = 540 - el("pa").offsetWidth / 2;
  el("pa").style.setProperty("--tip", r.left + x * factor - left + "px");
  style("pa", {
    top: r.top + y * factor + (above ? -158 : 34) + "px",
    opacity: Math.min(fade, clamp((to - n) / 6)),
    transform: "translateX(-50%) scale(" + (0.92 + 0.08 * fade) + ")",
  });
}
function frame(n) {
  const end = n >= 546;
  const phase = 50 + 3.6 * Math.sin((Math.PI * n) / 180);
  style("ground", {
    background: end ? "linear-gradient(#ff004d,#ff7a1a)" : "linear-gradient(#8ea2ff,#bb9fff " + phase + "%,#e79bff)",
  });
  show("scene", !end);
  opening(n);
  camera(n);
  if (!end) shot(n);
  else ring.remove();
  caption(n);
  style("end", { opacity: +end });
  [...el("end").children].forEach((node, i) => {
    node.style.opacity = +(n >= [546, 552, 561, 570][i]);
    if (i === 0) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 546, 552)) + ")";
  });
}
