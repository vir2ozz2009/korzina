// 30 frames per second. Frame 36 is time zero in the storyboard.
const twin = 1180 / 870;
const picture = (id, src = id) => '<img alt="" id="' + id + '" src="assets/' + src + '.webp">';
const screen = (html) => '<div class="screen">' + html + "</div>";
phone("fruit", screen(picture("berry") + picture("waiting") + picture("confirmed")));
phone("stock", screen(picture("catalog")));
phone(
  "left",
  screen(
    picture("smallStock", "compact") +
      '<div id="chatLeft">' +
      picture("seller1") +
      picture("answer") +
      picture("seller2") +
      '<div id="sendText"></div></div>',
  ),
);
phone(
  "right",
  screen(
    picture("cake") +
      '<div id="cover"></div><div id="form">' +
      picture("request") +
      picture("typed") +
      '<div id="write"></div></div><div id="chatRight">' +
      picture("buyer1") +
      picture("buyer2") +
      "</div>",
  ),
);
el("left").classList.add("pair");
el("right").classList.add("pair");
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const taps = [
  [66, "fruit", 85.35, 734],
  [354, "right", 113, 732],
  [427, "right", 175, 714],
  [495, "left", 312, 710],
];
const question = "Надпись С днём рождения, в субботу",
  reply = "Готово, 2 400 ₽";
function touches(n) {
  ring.remove();
  const evt = taps.find(([start]) => n >= start && n - start < 7.2);
  if (!evt) return;
  const [start, device, x, y] = evt,
    age = n - start;
  const d = (120 - 40 * clamp(age / 4.5)) / (device === "fruit" ? scale : twin);
  Object.assign(ring.style, {
    left: x + "px",
    top: 54 + y + "px",
    width: d + "px",
    height: d + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  sel("#" + device + " .glass").append(ring);
}
function caption(n) {
  const fruit = n >= 210 && n < 294;
  const cake = n >= 366 && n < 426;
  if (!fruit && !cake) {
    style("pa", { opacity: 0 });
    return;
  }
  const r = sel(fruit ? "#stock .screen" : "#right .screen").getBoundingClientRect();
  const [start, end] = fruit ? [210, 294] : [366, 426];
  const p = clamp((n - start) / 7.5);
  sel("#pa span").textContent = fruit ? "12 человек ждут" : "Изделие на заказ";
  el("pa").classList.toggle("above", cake);
  const width = el("pa").offsetWidth;
  const left = fruit ? 540 - width / 2 : 1034 - width;
  const tip = fruit ? r.left + (r.width * 132) / 390 : r.left + 125 * twin;
  const bottom = fruit ? r.top + (r.width * 438) / 390 + 34 : r.top + 335 * twin - 158;
  el("pa").style.setProperty("--tip", tip - left + "px");
  style("pa", {
    left: left + "px",
    top: bottom + "px",
    opacity: Math.min(p, clamp((end - n) / 6)),
    transform: "scale(" + (0.92 + 0.08 * p) + ")",
  });
}
function type(id, text, n, from, to, send) {
  const field = el(id);
  show(id, n >= from && n < send);
  const length = Math.min(text.length, 1 + Math.floor(clamp((n - from) / (to - from)) * text.length));
  field.textContent = text.slice(0, length);
  if ((n - from) % 15 < 10) field.insertAdjacentHTML("beforeend", '<i class="cursor"></i>');
}
function shot(n) {
  show("berry", n < 69);
  show("waiting", n >= 69 && n < 72);
  show("confirmed", n >= 72);
  const lift = ease(n, 357, 369);
  style("cover", { opacity: 0.4 * lift });
  style("form", { display: lift ? "block" : "none", transform: "translateY(" + (1 - lift) * 460 + "px)" });
  show("typed", n >= 384);
  type("write", question, n, 384, 426, 430);
  type("sendText", reply, n, 456, 492, 498);
  style("chatLeft", {
    display: n >= 438 ? "block" : "none",
    transform: "translateX(" + 100 * (1 - ease(n, 438, 448.5)) + "%)",
  });
  style("chatRight", {
    display: n >= 430 ? "block" : "none",
    transform: "translateX(" + 100 * (1 - ease(n, 430, 440.5)) + "%)",
  });
  show("answer", n >= 456 && n < 498);
  show("seller2", n >= 498);
  show("buyer2", n >= 510);
  touches(n);
}
function camera(n) {
  const a = ease(n, 84, 99) - ease(n, 141, 156),
    b = ease(n, 210, 225) - ease(n, 279, 294);
  const blur = 1 - ease(n, 28.5, 36);
  const transform = (x, y, k) => "translate(" + x + "px," + y + "px) scale(" + k + ")";
  style("fruit", {
    display: n < 198 ? "block" : "none",
    filter: blur ? "blur(" + blur * 13 + "px) brightness(" + (1 - 0.45 * blur) + ")" : "none",
    transform: transform(0, -635 * a - 1960 * ease(n, 186, 198), scale * (1 + 0.6 * a)),
  });
  style("stock", {
    display: n >= 198 && n < 342 ? "block" : "none",
    transform: transform(
      0,
      1790 * (1 - ease(n, 198, 210)) - 1950 * ease(n, 330, 342) - 96 * b,
      scale * (1 + 0.6 * b),
    ),
  });
  const offset = twin * 188 + 20;
  for (const id of ["left", "right"])
    style(id, {
      display: n >= 342 ? "block" : "none",
      transform: transform(id === "left" ? -offset : offset, 1650 * (1 - ease(n, 342, 354)) - 90, twin),
    });
}
function frame(n) {
  const end = n >= 546;
  const mid = 50 + 3.6 * Math.sin((n * Math.PI) / 180);
  style("ground", {
    background: end
      ? "linear-gradient(#ff004d,#ff7a1a)"
      : "linear-gradient(#7fd6c2,#b9dc9e " + mid + "%,#f3e27a)",
  });
  const up = ease(n, 27, 33);
  style("title", {
    opacity: clamp((n - 3.6) / 9) * (1 - up),
    transform: "translateY(calc(-50% - " + 60 * up + "px))",
  });
  show("scene", !end);
  if (!end) {
    camera(n);
    shot(n);
    caption(n);
  } else {
    ring.remove();
    style("pa", { opacity: 0 });
  }
  style("end", { opacity: +end });
  [...el("end").children].forEach((node, i) => {
    node.style.opacity = +(n >= [546, 552, 561, 570][i]);
    if (!i) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 546, 552)) + ")";
  });
}
