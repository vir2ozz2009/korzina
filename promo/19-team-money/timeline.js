// Korzina 19, cut 2. Absolute frame numbers on a 30 fps time base.
const shots = [
  ["chat", []],
  ["staff", ["team", "saveDialog"]],
  ["buyer", ["cart", "checkout", "chosen", "upload", "pending", "sent"]],
  ["owner", ["money", "order", "paid"]],
  ["history", ["operations"]],
  ["picker", ["packing0", "packing1", "packing2"]],
];
const switches = [184, 360, 450, 630, 714];
for (const [id, names] of shots) {
  if (id === "chat") {
    createIntro();
    continue;
  }
  phone(
    id,
    '<div class="viewport">' +
      names
        .map(
          (name) =>
            '<img alt="" id="' + name + '" src="assets/' + (name === "saveDialog" ? "olga-save" : name) + '.webp">',
        )
        .join("") +
      "</div>",
  );
}

sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
sel("#staff .glass").insertAdjacentHTML(
  "beforeend",
  '<div id="shade"></div><div id="drawer"><img alt="" id="staffSheet" src="assets/olga-off.webp"><img alt="" id="enabledSheet" src="assets/olga-on.webp"></div>',
);

const taps = [
  [212, 340, 256, "staff"],
  [246, 346, 506, "staff"],
  [313, 195, 622, "staff"],
  [343, 276.5, 429.5, "staff"],
  [373, 195, 726, "buyer"],
  [393, 280.5, 533, "buyer"],
  [411, 195, 440, "buyer"],
  [498, 195, 127, "owner"],
  [534, 195, 726, "owner"],
  [758, 340, 369, "picker"],
  [790, 340, 426, "picker"],
];

const ratio = (x, a, b) => clamp((x - a) / (b - a));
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

function content(n) {
  // In the product the permission list is a sheet. Slide its top edge, keeping the staff list fixed.
  opening(n);
  const lifting = ease(n, 215, 227) - ease(n, 346, 358);
  const confirm = n >= 316 && n < 346;
  const enabled = n >= 249;
  show("team", !confirm);
  show("saveDialog", confirm);
  show("staffSheet", !enabled);
  show("enabledSheet", enabled);
  style("shade", { background: "rgba(41,41,41," + (confirm ? 0 : 0.4 * lifting) + ")" });
  style("drawer", {
    display: lifting && !confirm ? "block" : "none",
    transform: "translateY(" + (1 - lifting) * 462 + "px)",
    clipPath: "inset(" + (enabled ? 336 : 352) + "px 0 0 0 round 24px 24px 0 0)",
  });
  // The order action opens a confirmation sheet. Match the screenshot outside the app viewport, too.
  const tone = confirm ? "linear-gradient(#717171 calc(100% - 23px),#a9a9a9 0)" : "#f3f3f3";
  sel("#staff .glass").style.background = tone;
  const selection =
    n < 376 ? "cart" : n < 396 ? "checkout" : n < 409 ? "chosen" : n < 414 ? "upload" : n < 432 ? "pending" : "sent";
  for (const id of shots[2][1]) show(id, id === selection);
  const pushing = ease(n, 501, 511.5);
  show("money", n < 512);
  show("order", n >= 501 && n < 537);
  style("order", { transform: "translateX(" + (1 - pushing) * 100 + "%)" });
  show("paid", n >= 537);
  show("operations", true);
  const modal = n >= 501 && n < 537;
  sel("#owner .glass").style.background = n >= 537 ? "linear-gradient(#fff 55px,#f3f3f3 55px)" : "#f3f3f3";
  if (modal)
    sel("#owner .glass").style.background =
      "linear-gradient(to right,transparent " +
      (1 - pushing) * 100 +
      "%,#fff 0) 0 100% / 100% 23px no-repeat," +
      "linear-gradient(to right,#f3f3f3 " +
      (1 - pushing) * 100 +
      "%,#aaa 0)";
  for (let i = 0; i < 3; i++) show("packing" + i, i === (n < 761 ? 0 : n < 793 ? 1 : 2));
  sel("#picker .glass").style.background = "linear-gradient(#fff 55px,#f3f3f3 55px)";
  touch(n);
}
function camera(n) {
  const move = (a, b) => ease(n, a, a + 15) - ease(n, b - 15, b);
  const levels = [0.49 * (1 - ease(n, 122, 137)), move(227, 312), 0, move(552, 618), move(651, 711), move(733, 845)];
  const shifts = [327, -407, 0, -177, 193, -20];
  shots.forEach(([id], i) => {
    const arrive = i ? switches[i - 1] : -20;
    const leave = switches[i] ?? 852;
    const visible = n >= arrive && n < leave + 12;
    show(id, visible);
    if (!visible) return;
    const offset = 1980 * (1 - ease(n, arrive, arrive + 12) - ease(n, leave, leave + 12)) + shifts[i] * levels[i];
    const zoom = scale * (1 + 0.6 * levels[i]);
    style(id, { transform: "translateY(" + offset + "px) scale(" + zoom + ")" });
  });
}

function caption(n) {
  const hints = [
    [251, 307, "Деньги — только вам", "staff", 346, 548],
    [552, 618, "Оплата подтверждена", "owner", 172, 458],
    [732, 839, "Ольга собирает заказ", "picker", 98, 292],
  ];
  const h = hints.find(([a, b]) => n >= a && n < b);
  if (!h) {
    style("pa", { opacity: 0 });
    return;
  }
  const [from, to, words, id, x, y] = h;
  el("pa").classList.toggle("above", id === "picker");
  const r = sel("#" + id + " .viewport").getBoundingClientRect();
  const factor = r.width / 390;
  sel("#pa span").textContent = words;
  // Leave no fragments of the secondary action labels visible behind the status caption.
  el("pa").style.minWidth = id === "owner" ? "892px" : "624px";
  const w = el("pa").offsetWidth;
  const tip = r.left + x * factor;
  const left =
    id === "picker"
      ? Math.max(44, r.left + 16 * factor)
      : Math.max(44, Math.min(1036 - w, Math.max(540 - w / 2, tip + 85 - w)));
  const into = clamp((n - from) / 7.5);
  el("pa").style.setProperty("--tip", tip - left + "px");
  style("pa", {
    top: r.top + y * factor + (id === "picker" ? -156 : 32) + "px",
    left: left + "px",
    opacity: Math.min(into, clamp((to - n) / 6)),
    transform: "scale(" + (0.92 + 0.08 * into) + ")",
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
    caption(n);
  } else {
    ring.remove();
    style("pa", { opacity: 0 });
  }
  const t = (n - 135) / 30;
  const blur = ratio(t, -0.1, 0.1) * (1 - ratio(t, 1.56, 1.98));
  style("scene", { filter: blur ? "blur(" + 31 * blur + "px) brightness(" + (1 - 0.45 * blur) + ")" : "none" });
  const up = ratio(t, 1.46, 1.73);
  style("title", {
    opacity: Math.min(ratio(t, 0.04, 0.27), 1 - up),
    transform: "translateY(calc(-50% - " + 60 * up + "px))",
  });
  style("end", { opacity: +end });
  [...el("end").children].forEach((node, i) => {
    node.style.opacity = +(n >= [852, 858, 867, 876][i]);
    if (!i) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 852, 858)) + ")";
  });
}
