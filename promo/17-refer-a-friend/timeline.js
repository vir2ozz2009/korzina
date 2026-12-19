// Master clock at 30 fps. The invitation and its reward are shown before any tap.
const formSteps = [
  [664, "open"],
  [709, "friend"],
  [718, "discount3"],
  [721, "discount30"],
  [724, "discount300"],
  [769, "bonus"],
  [778, "bonus3"],
  [781, "bonus30"],
  [784, "reward"],
  [817, "saving"],
];
const stages = formSteps.map(([, name]) => name);
const screens = ["referrals", "invite", "accepted", "ordered", "issued", "offer", ...stages, "enabled"];
const photo = (s) => '<img id="' + s + '" src="assets/' + s + '.webp" alt="">';
const view = (s) => '<div class="viewport">' + s + "</div>";
phone("anna", view(photo("referrals")) + picker + chat);
phone("lena", view(photo("invite")));
const historySteps = [
  [378, "accepted"],
  [453, "ordered"],
  [509, "issued"],
];
phone(
  "history",
  view(
    historySteps.map(([, name]) => photo(name)).join("") + '<div id="friendVeil"></div><div id="friendFocus"></div>',
  ),
);
phone("thanks", view(photo("offer")));
phone(
  "merchant",
  view(
    photo("enabled") +
      '<div id="resultsVeil"></div><div id="sunken"></div>' +
      stages.map(photo).join("") +
      '<div id="pending"><i></i></div>',
  ),
);
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const starts = [0, 258, 378, 574, 664],
  units = ["anna", "lena", "history", "thanks", "merchant"];
const taps = [
  [126, 195, 211],
  [162, 115, 652],
  [706, 90, 407],
  [766, 90, 488],
  [814, 195, 604],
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
// Enlarge the real history row. It appears only after the invitation has been accepted.
function historyFrame(n) {
  const state = historySteps.findLast(([at]) => n >= at)[1];
  for (const [, name] of historySteps) show(name, name === state);
  const lift = ease(n, 395, 407) - ease(n, 550, 562);
  style("friendVeil", { opacity: lift });
  const q = el("friendFocus");
  q.dataset.state = state;
  const pulse = ease(n, 453, 462) - ease(n, 466, 477) + ease(n, 509, 518) - ease(n, 525, 537);
  style("friendFocus", {
    backgroundImage: 'url("assets/' + state + '.webp")',
    opacity: clamp(lift * 3),
    transform: "scale(" + (1 + 0.022 * lift + 0.018 * pulse) + ")",
  });
}
// Project only the four figures from the seller's Results section. The phone stays behind it.
const metrics = [
  ["12", "Приглашённые", "M15 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M8 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M19 8v6m-3-3h6"],
  ["7", "Состоявшиеся покупки", "M4 7h16l1 14H3L4 7ZM8 10V7a4 4 0 0 1 8 0v3"],
  [
    "7",
    "Выдано наград",
    "M3 9h18v4H3zM5 13v8h14v-8M12 9v12M12 9C2 9 5 2 8 3c2 0 4 6 4 6Zm0 0c10 0 7-7 4-6-2 0-4 6-4 6Z",
  ],
  [
    "2 100 ₽",
    "Использовано",
    "M4 5h15v15H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2l12-2v3M21 10h-6a2 2 0 0 0 0 5h6zM16 12.5h.15",
  ],
];
const block = document.createElement("section");
block.id = "figures";
block.innerHTML =
  '<div class="results-heading">Результаты</div><div class="metrics">' +
  metrics
    .map(
      ([number, label, icon]) =>
        '<div class="metric">' + path(icon, 24) + "<b>" + number + "</b><span>" + label + "</span></div>",
    )
    .join("") +
  "</div>";
sel("#merchant .viewport").append(block);
function results(n) {
  const lift = ease(n, 877, 890) - ease(n, 1047, 1059);
  style("resultsVeil", { opacity: ease(n, 868, 880) - ease(n, 1054, 1067) });
  style("figures", {
    opacity: clamp(lift * 2.4),
    transform: "translateY(" + 74 * (1 - lift) + "px) scale(" + (0.85 + 0.15 * lift) + ")",
  });
  for (const [i, card] of [...block.querySelectorAll(".metric")].entries()) {
    const a = [891, 920, 956, 986][i];
    const active = ease(n, a, a + 9) - ease(n, a + 26, a + 36);
    card.style.setProperty("--highlight", active);
  }
}
function program(n) {
  const chosen = formSteps.findLast(([at]) => n >= at)[1];
  for (const s of stages) show(s, s === chosen && n < 832);
  // After Enabling, the real app closes the sheet and displays both amounts in one card.
  const slide = ease(n, 819, 831),
    dy = 615 * slide;
  style("saving", { transform: "translateY(" + dy + "px)" });
  style("pending", { display: n >= 817 && n < 832 ? "grid" : "none", transform: "translateY(" + dy + "px)" });
  sel("#pending i").style.transform = "rotate(" + (n - 817) * 16 + "deg)";
  style("sunken", { opacity: 1 - slide });

  results(n);
  sel("#merchant .glass").style.background =
    "linear-gradient(rgb(" +
    [1, 2, 3].map(() => Math.round(170 + 85 * slide)).join(",") +
    ") 0 55px," +
    (n < 822 ? "white" : "#f3f3f3") +
    " 55px)";
}
function shot(n) {
  const move = (a, b) => ease(n, a, a + 15) - ease(n, b - 15, b);
  const zooms = [move(65, 146) + move(198, 246), move(282, 360), move(396, 565), move(592, 646), move(679, 1069)];
  const offset = [n < 150 ? 427 : -797, 133, -50, 431, -30 + 338 * ease(n, 818, 834) - 620 * ease(n, 860, 882)];
  for (const [i, name] of units.entries()) {
    const a = starts[i],
      b = starts[i + 1] || 1074;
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
  if (n >= 378 && n < 586) historyFrame(n);
  if (n >= 664) program(n);
  touches(n);
}
function note(n) {
  const hints = [
    [403, 453, "Друг принял приглашение", "#history", 195, 326, true],
    [684, 810, "Обе суммы задаёт продавец", "#merchant", 195, 156, true],
    [882, 1047, "Продавец видит статистику акции", "#merchant", 195, 274, true],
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
  const end = n >= 1074,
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
    c.style.opacity = +(n >= [1074, 1080, 1089, 1098][i]);
    if (!i) c.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 1074, 1080)) + ")";
  });
}
