// 20 seconds at 30 fps. Customer, then seller on the left and customer on the right.
const twin = 1180 / 870,
  question = "Надпись С днём рождения, в субботу",
  reply = "Готово, 2 400 ₽";
const picture = (id) => '<img alt="" id="' + id + '" src="assets/' + id + '.webp">';
const screen = (html) => '<div class="screen">' + html + "</div>";
phone(
  "single",
  screen(
    picture("cake") +
      '<div id="cover"></div><div id="form">' +
      picture("request") +
      picture("typed") +
      '<div id="write"></div></div>',
  ),
);
phone(
  "left",
  screen(
    '<div id="chatLeft">' +
      picture("seller1") +
      picture("answer") +
      picture("seller2") +
      '<div id="sendText"></div></div>',
  ),
);
phone("right", screen('<div id="chatRight">' + picture("buyer1") + picture("buyer2") + "</div>"));
for (const q of ["single", "left", "right"]) el(q).classList.add("pair");
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const taps = [
  [90, "single", 113, 732],
  [282, "single", 175, 714],
  [423, "left", 312, 710],
];
function touches(n) {
  ring.remove();
  const evt = taps.find(([start]) => n >= start && n - start < 7.2);
  if (!evt) return;
  const [start, device, x, y] = evt,
    age = n - start;
  const d = (120 - 40 * clamp(age / 4.5)) / (device === "single" ? scale : twin);
  Object.assign(ring.style, {
    left: x + "px",
    top: 54 + y + "px",
    width: d + "px",
    height: d + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  sel("#" + device + " .glass").append(ring);
}
const captions = [
  [42, 90, "single", 114, 705, "Клиент выбирает торт"],
  [312, 374, "left", 145, 165, "Вы получаете заявку"],
  [435, 507, "right", 120, 246, "Клиент видит цену"],
];
function caption(n) {
  const item = captions.find(([a, b]) => n >= a && n < b);
  if (!item) {
    style("pa", { opacity: 0 });
    return;
  }
  const [start, end, id, x, y, label] = item;
  const r = sel("#" + id + " .screen").getBoundingClientRect();
  const p = clamp((n - start) / 7.5);
  sel("#pa span").textContent = label;
  const first = id === "single";
  el("pa").classList.toggle("above", first);
  const width = el("pa").offsetWidth;
  const left = first ? 540 - width / 2 : id === "left" ? 46 : 1034 - width;
  const tip = r.left + (r.width * x) / 350;
  const top = r.top + (r.width * y) / 350 + (first ? -164 : 40);
  el("pa").style.setProperty("--tip", tip - left + "px");
  style("pa", {
    left: left + "px",
    top: top + "px",
    opacity: Math.min(p, clamp((end - n) / 6)),
    transform: "scale(" + (0.92 + 0.08 * p) + ")",
  });
}
function type(id, text, n, from, to, send) {
  const field = el(id);
  show(id, n >= from && n < send);
  const length = Math.min(text.length, 1 + Math.floor(clamp((n - from) / (to - from)) * (text.length - 1)));
  field.textContent = text.slice(0, length);
  if ((n - from) % 15 < 10) field.insertAdjacentHTML("beforeend", '<i class="cursor"></i>');
}
function shot(n) {
  const lift = ease(n, 93, 105);
  style("cover", { opacity: 0.4 * lift });
  style("form", { display: lift ? "block" : "none", transform: "translateY(" + (1 - lift) * 460 + "px)" });
  show("typed", n >= 138);
  type("write", question, n, 138, 223, 297);
  type("sendText", reply, n, 375, 413, 426);
  show("answer", n >= 375 && n < 426);
  show("seller2", n >= 426);
  show("buyer2", n >= 432);
  touches(n);
}
function camera(n) {
  const zoom = ease(n, 120, 135) - ease(n, 261, 276);
  const blur = 1 - ease(n, 28.5, 36);
  const transform = (x, y, k) => "translate(" + x + "px," + y + "px) scale(" + k + ")";
  style("single", {
    display: n < 297 ? "block" : "none",
    filter: blur ? "blur(" + blur * 13 + "px) brightness(" + (1 - 0.45 * blur) + ")" : "none",
    transform: transform(0, -560 * zoom - 1960 * ease(n, 285, 297), scale * (1 + 0.6 * zoom)),
  });
  const offset = twin * 188 + 20;
  for (const id of ["left", "right"])
    style(id, {
      display: n >= 297 ? "block" : "none",
      transform: transform(id === "left" ? -offset : offset, 1650 * (1 - ease(n, 297, 309)) - 90, twin),
    });
}
function frame(n) {
  const end = n >= 510;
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
    node.style.opacity = +(n >= [510, 516, 525, 534][i]);
    if (!i) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 510, 516)) + ")";
  });
}
