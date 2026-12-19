// Master clock at 30 fps. The invitation and its reward are shown before any tap.
const formSteps = [
  [468, "open"],
  [513, "friend"],
  [522, "discount3"],
  [525, "discount30"],
  [528, "discount300"],
  [573, "bonus"],
  [582, "bonus3"],
  [585, "bonus30"],
  [588, "reward"],
  [621, "saving"],
];
const stages = formSteps.map(([, name]) => name);
const screens = ["referrals", "invite", "offer", ...stages, "enabled"];
const photo = (s) => '<img id="' + s + '" src="assets/' + s + '.webp" alt="">';
const view = (s) => '<div class="viewport">' + s + "</div>";
phone("anna", view(photo("referrals")) + picker + chat);
phone("lena", view(photo("invite")));
phone("thanks", view(photo("offer")));
phone(
  "merchant",
  view(
    photo("enabled") +
      '<div class="defocus before"></div><div class="defocus after"></div><div id="sunken"></div>' +
      stages.map(photo).join("") +
      '<div id="pending"><i></i></div>',
  ),
);
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const starts = [0, 258, 378, 468],
  units = ["anna", "lena", "thanks", "merchant"];
const taps = [
  [126, 195, 270],
  [162, 115, 652],
  [510, 90, 407],
  [570, 90, 488],
  [618, 195, 604],
];
function touches(n) {
  ring.remove();
  const tap = taps.find(([at]) => n >= at && n < at + 7.2);
  if (!tap) return;
  const [at, x, y] = tap,
    age = n - at,
    glass = sel((at < 258 ? "#anna" : "#merchant") + " .glass"),
    z = glass.getBoundingClientRect().width / 390,
    d = (120 - 40 * clamp(age / 4.5)) / z;
  Object.assign(ring.style, {
    left: x + "px",
    top: 54 + y + "px",
    width: d + "px",
    borderWidth: 10 / z + "px",
    height: d + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  glass.append(ring);
}
function early(frameNo) {
  const n = frameNo - 108;
  const p = ease(n, 24, 36);
  style("cover", { opacity: 0.68 * ease(n, 21, 32) });
  style("picker", { transform: "translateY(" + 368 * (1 - p) + "px)" });
  el("recipient").classList.toggle("checked", n >= 57);
  const slide = ease(n, 72, 82.5);
  style("chat", { transform: "translateX(" + 100 * (1 - slide) + "%)" });
  show("picker", n < 83 && n >= 24);
  show("cover", n < 83 && n >= 21);
  show("chat", n >= 72);
  const blur = 1 - ease(frameNo, 66, 80);
  style("anna", { filter: blur ? "blur(" + 26 * blur + "px) brightness(" + (1 - 0.51 * blur) + ")" : "none" });
  style("title", {
    opacity: 1 - clamp((frameNo - 63) / 11),
    transform: "translateY(calc(-50% - " + 60 * ease(frameNo, 63, 75) + "px))",
  });
}
function program(n) {
  const chosen = formSteps.findLast(([at]) => n >= at)[1];
  for (const s of stages) show(s, s === chosen && n < 636);
  // After Enabling, the real app closes the sheet and displays both amounts in one card.
  const slide = ease(n, 623, 635),
    dy = 615 * slide;
  style("saving", { transform: "translateY(" + dy + "px)" });
  style("pending", { display: n >= 621 && n < 636 ? "grid" : "none", transform: "translateY(" + dy + "px)" });
  sel("#pending i").style.transform = "rotate(" + (n - 621) * 16 + "deg)";
  style("sunken", { opacity: 1 - slide });
  const focus = ease(n, 665, 686) - ease(n, 783, 799);
  for (const pane of document.querySelectorAll(".defocus")) pane.style.opacity = focus;
  sel("#merchant .glass").style.background =
    "linear-gradient(rgb(" +
    [1, 2, 3].map(() => Math.round(170 + 85 * slide)).join(",") +
    ") 0 55px," +
    (n < 626 ? "white" : "#f3f3f3") +
    " 55px)";
}
function shot(n) {
  const move = (a, b) => ease(n, a, a + 15) - ease(n, b - 15, b);
  const zooms = [move(65, 146) + move(198, 246), move(282, 360), move(396, 450), move(483, 804)];
  const offset = [n < 150 ? 514 : -797, 133, 431, -30 + 338 * ease(n, 622, 638) - 545 * ease(n, 664, 683)];
  for (const [i, name] of units.entries()) {
    const a = starts[i],
      b = starts[i + 1] || 810;
    const on = n >= a && n < b + 12;
    show(name, on);
    if (!on) continue;
    const q = zooms[i];
    const y = offset[i] * q + 1940 * ((i ? 1 - ease(n, a, a + 12) : 0) - ease(n, b, b + 12));
    const x = i === 0 ? -3 * q : 0;
    style(name, { transform: "translate(" + x + "px," + y + "px) scale(" + scale * (1 + 0.6 * q) + ")" });
  }
  if (n < 270) early(n);
  else style("title", { opacity: 0 });
  if (n >= 468) program(n);
  touches(n);
}
function note(n) {
  const hints = [
    [396, 450, "Награда пригласившему", "#thanks", 195, 249, false],
    [488, 614, "Обе суммы задаёт продавец", "#merchant", 195, 156, true],
    [684, 783, "Продавец видит статистику акции", "#merchant", 195, 345, true],
  ];
  const hint = hints.find(([a, b]) => n >= a && n < b);
  if (!hint) {
    style("pa", { opacity: 0 });
    return;
  }
  const [a, b, label, id, x, y, above] = hint;
  const r = sel(id + " .viewport").getBoundingClientRect(),
    factor = r.width / 390,
    enter = clamp((n - a) / 7.5);
  sel("#pa span").textContent = label;
  el("pa").classList.toggle("above", above);
  const left = 540 - el("pa").offsetWidth / 2;
  el("pa").style.setProperty("--tip", r.left + x * factor - left + "px");
  style("pa", {
    top: r.top + y * factor + (above ? -158 : 34) + "px",
    opacity: Math.min(enter, clamp((b - n) / 6)),
    transform: "translateX(-50%) scale(" + (0.92 + 0.08 * enter) + ")",
  });
}
function frame(n) {
  const end = n >= 810,
    phase = 50 + 3.8 * Math.sin((Math.PI * n) / 180);
  style("ground", {
    background: end ? "linear-gradient(#ff004d,#ff7a1a)" : "linear-gradient(#7fd6c2,#b9dc9e " + phase + "%,#f3e27a)",
  });
  show("scene", !end);
  if (!end) {
    shot(n);
    note(n);
  } else {
    style("pa", { opacity: 0 });
    style("title", { opacity: 0 });
    ring.remove();
  }
  style("end", { opacity: +end });
  [...el("end").children].forEach((c, i) => {
    c.style.opacity = +(n >= [810, 816, 825, 834][i]);
    if (!i) c.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 810, 816)) + ")";
  });
}
