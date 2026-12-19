// 19 · Delegation. All times below in frames at 30 fps. Each viewport is a real component render.
const shots = [
  ["picker", 132, 271, ["packing0", "packing1", "packing2"]],
  ["accountant", 271, 407, ["review", "order", "paid"]],
  ["staff", 407, 747, ["team", "after", "dima", "manager", "roles", "confirm"]],
  ["owner", 747, 852, ["audit"]],
];
const taps = [
  [184, 340, 369, "picker"],
  [223, 340, 426, "picker"],
  [311, 195, 670, "accountant"],
  [346, 195, 726, "accountant"],
  [430, 337, 328, "staff"],
  [526, 311, 460, "staff"],
  [569, 30, 570, "staff"],
  [606, 195, 622, "staff"],
  [647, 277, 430, "staff"],
];
intro();
makePanels();
for (const [id, a, b, files] of shots) {
  phone(
    id,
    '<div class="viewport">' +
      files.map((name) => '<img alt="" id="' + name + '" src="assets/' + name + '.webp">').join("") +
      "</div>",
  );
}
for (const [id, type] of [
  ["picker", "packing"],
  ["accountant", "payment"],
  ["owner", "activity"],
]) {
  sel("#" + id + " .viewport").insertAdjacentHTML("beforeend", '<div class="veil ' + type + '"></div>');
}
const spot = document.createElement("div");
spot.id = "spot";
function touch(n) {
  ring.remove();
  const active = taps.find(([f]) => n >= f && n < f + 7.2);
  if (!active) return;
  const [start, x, y, id] = active;
  const age = n - start;
  const d = (120 - 40 * clamp(age / 4.5)) / (sel("#" + id + " .glass").getBoundingClientRect().width / 390);
  Object.assign(ring.style, {
    left: x + "px",
    top: 54 + y + "px",
    width: d + "px",
    height: d + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  sel("#" + id + " .glass").append(ring);
}

function focus(n) {
  spot.remove();
  const emphasis = [
    [357, 395, "accountant", 19, 394, 352, 71],
    [459, 508, "staff", 17, 575, 362, 39],
    [548, 573, "staff", 13, 546, 364, 47],
    [585, 608, "staff", 20, 554, 349, 44],
    [668, 738, "staff", 21, 293, 348, 68],
    [779, 837, "owner", 12, 140, 366, 59],
  ].find(([a, b]) => n >= a && n < b);
  if (!emphasis) return;
  const [from, to, id, x, y, w, h] = emphasis;
  Object.assign(spot.style, {
    left: x + "px",
    top: y + "px",
    width: w + "px",
    height: h + "px",
    opacity: ease(n, from, from + 6) * (1 - ease(n, to - 5, to)),
  });
  sel("#" + id + " .viewport").append(spot);
}
function sheet(id, top, amount) {
  style(id, {
    display: amount > 0 ? "block" : "none",
    transform: "translateY(" + (768 - top) * (1 - amount) + "px)",
    clipPath: amount === 1 ? "none" : "inset(" + top + "px 0 0 0 round 24px 24px 0 0)",
  });
}
function content(n) {
  for (let i = 0; i < 3; i++) show("packing" + i, i === (n < 187 ? 0 : n < 226 ? 1 : 2));
  const light = "linear-gradient(white 55px,#f3f3f3 55px)";
  sel("#picker .glass").style.background = light;
  show("review", n < 314);
  show("order", n >= 314 && n < 349);
  show("paid", n >= 349);
  sel(".payment").style.opacity = ease(n, 348, 356) * (1 - ease(n, 396, 405));
  sel(".packing").style.opacity = ease(n, 140, 152) * (1 - ease(n, 258, 269));
  sel(".activity").style.opacity = ease(n, 758, 768) * (1 - ease(n, 839, 850));
  sel("#accountant .glass").style.background = n >= 349 ? light : "linear-gradient(#aaa calc(100% - 23px),#fff 0)";
  const dima = ease(n, 433, 445);
  const isManager = n >= 572;
  const list = ease(n, 529, 541) - ease(n, 572, 584);
  show("team", n < 650);
  show("after", n >= 650);
  sheet("dima", 352, n < 572 ? dima : 0);
  sheet("manager", 468, isManager && n < 650 ? 1 : 0);
  sheet("roles", 464, list);
  show("confirm", n >= 609 && n < 650);
  const under = n >= 609 && n < 650;
  const tint = under ? "#717171" : list === 1 ? "#747474" : dima === 1 && n < 650 ? "#aaa" : "#f3f3f3";
  sel("#staff .glass").style.background =
    dima && n < 650
      ? "linear-gradient(" + tint + " calc(100% - 23px)," + (under ? "#aaa" : "white") + " 0)"
      : "#f3f3f3";
  show("audit", true);
  focus(n);
  touch(n);
}
function camera(n) {
  const hold = (a, b) => ease(n, a, a + 15) - ease(n, b - 15, b);
  const pick = hold(151, 270);
  const before = hold(285, 361),
    after = hold(346, 405);
  const form = hold(439, 615),
    dialog = hold(600, 663),
    saved = hold(648, 742),
    history = hold(763, 848);
  const framing = [
    [1 + 0.46 * pick, 40 * pick],
    [1 + 0.32 * before + 0.46 * after, -326 * before + 310 * after],
    [1 + 0.41 * form + 0.36 * dialog + 0.45 * saved, -269 * form + 84 * dialog + 79 * saved],
    [1 + 0.47 * history, 110 * history],
  ];
  shots.forEach(([id, arrive, leave], i) => {
    const visible = n >= arrive && n < Math.min(852, leave + 12);
    show(id, visible);
    if (!visible) return;
    const [z, dy] = framing[i];
    const offset = 1980 * (1 - ease(n, arrive, arrive + 12) - ease(n, leave, leave + 12)) + dy;
    style(id, { transform: "translateY(" + offset + "px) scale(" + scale * z + ")" });
  });
}
function frame(n) {
  const end = n >= 852;
  const phase = 50 + 3.6 * Math.sin((Math.PI * (Math.min(n, 852) - 852)) / 180);
  style("ground", { background: "linear-gradient(180deg,#ff004d,#ff3d34 " + Math.round(phase * 4) / 4 + "%,#ff7a1a)" });
  show("scene", !end);
  if (!end) {
    camera(n);
    content(n);
  } else {
    ring.remove();
    spot.remove();
  }
  graphics(n);
  style("end", { opacity: +end });
  [...el("end").children].forEach((node, i) => {
    node.style.opacity = +(n >= [852, 858, 867, 876][i]);
    if (!i) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 852, 858)) + ")";
  });
}
