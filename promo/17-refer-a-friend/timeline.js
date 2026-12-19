// Master clock: 30 frames per second. The 36-frame intertitle starts at 5.0 s.
const screens = ["referrals", "invite", "offer", "open", "friend", "reward", "saving", "enabled"];
const photo = (s) => '<img id="' + s + '" src="assets/' + s + '.webp" alt="">';
const view = (s) => '<div class="viewport">' + s + "</div>";
phone("anna", view(photo("referrals")) + picker + chat);
phone("lena", view(photo("invite")));
phone("thanks", view(photo("offer")));
phone(
  "merchant",
  view(
    photo("enabled") +
      '<div id="sunken"></div>' +
      ["open", "friend", "reward", "saving"].map(photo).join("") +
      '<div id="pending"><i></i></div>',
  ),
);
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const starts = [0, 186, 306, 396],
  units = ["anna", "lena", "thanks", "merchant"];
const taps = [
  [18, 195, 209],
  [54, 115, 652],
  [420, 90, 407],
  [456, 90, 488],
  [492, 195, 604],
];
function touches(n) {
  ring.remove();
  const tap = taps.find(([at]) => n >= at && n < at + 7.2);
  if (!tap) return;
  const [at, x, y] = tap,
    age = n - at,
    d = (120 - 40 * clamp(age / 4.5)) / scale;
  Object.assign(ring.style, {
    left: x + "px",
    top: 54 + y + "px",
    width: d + "px",
    height: d + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  sel((at < 186 ? "#anna" : "#merchant") + " .glass").append(ring);
}
function early(n) {
  const p = ease(n, 24, 36);
  style("cover", { opacity: 0.68 * ease(n, 21, 32) });
  style("picker", { transform: "translateY(" + 368 * (1 - p) + "px)" });
  el("recipient").classList.toggle("checked", n >= 57);
  const slide = ease(n, 72, 82.5);
  style("chat", { transform: "translateX(" + 100 * (1 - slide) + "%)" });
  show("picker", n < 83 && n >= 24);
  show("cover", n < 83 && n >= 21);
  show("chat", n >= 72);
  const t = (n - 150) / 30;
  const blur = t >= 0 && t < 1.2 ? 1 - clamp((t - 0.95) / 0.25) : 0;
  style("anna", { filter: blur ? "blur(" + 27 * blur + "px) brightness(" + (1 - 0.45 * blur) + ")" : "none" });
  style("title", {
    opacity: Math.min(clamp((t - 0.12) / 0.3), clamp((1.1 - t) / 0.2)),
    transform: "translateY(calc(-50% - " + 60 * clamp((t - 0.9) / 0.2) + "px))",
  });
}
function program(n) {
  const chosen = n < 423 ? "open" : n < 459 ? "friend" : n < 495 ? "reward" : "saving";
  for (const s of ["open", "friend", "reward", "saving"]) show(s, s === chosen && n < 510);
  // After Enabling, the real app closes the sheet and displays both amounts in one card.
  const slide = ease(n, 497, 509),
    dy = 615 * slide;
  style("saving", { transform: "translateY(" + dy + "px)" });
  style("pending", { display: n >= 495 && n < 510 ? "grid" : "none", transform: "translateY(" + dy + "px)" });
  sel("#pending i").style.transform = "rotate(" + (n - 495) * 16 + "deg)";
  style("sunken", { opacity: 1 - slide });
  sel("#merchant .glass").style.background =
    "linear-gradient(rgb(" +
    [1, 2, 3].map(() => Math.round(170 + 85 * slide)).join(",") +
    ") 0 55px," +
    (n < 500 ? "white" : "#f3f3f3") +
    " 55px)";
}
function shot(n) {
  const move = (a, b) => ease(n, a, a + 15) - ease(n, b - 15, b);
  const zooms = [move(90, 138), move(210, 288), move(324, 378), move(504, 540)];
  const offset = [-797, 133, 431, 302];
  for (const [i, name] of units.entries()) {
    const a = starts[i],
      b = starts[i + 1] || 546;
    const on = n >= a && n < b + 12;
    show(name, on);
    if (!on) continue;
    const q = zooms[i];
    const y = offset[i] * q + 1940 * ((i ? 1 - ease(n, a, a + 12) : 0) - ease(n, b, b + 12));
    const x = i === 0 ? -3 * q : 0;
    style(name, { transform: "translate(" + x + "px," + y + "px) scale(" + scale * (1 + 0.6 * q) + ")" });
  }
  if (n < 198) early(n);
  else style("title", { opacity: 0 });
  if (n >= 396) program(n);
  touches(n);
}
function note(n) {
  const hints = [
    [210, 288, "Скидка другу", "#lena", 192, 219, true],
    [324, 378, "Награда пригласившему", "#thanks", 195, 249, false],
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
  const shift = above ? 133 : 0;
  const left = 540 + shift - el("pa").offsetWidth / 2;
  el("pa").style.setProperty("--tip", r.left + x * factor - left + "px");
  style("pa", {
    top: r.top + y * factor + (above ? -158 : 34) + "px",
    opacity: Math.min(enter, clamp((b - n) / 6)),
    transform: "translateX(calc(-50% + " + shift + "px)) scale(" + (0.92 + 0.08 * enter) + ")",
  });
}
function frame(n) {
  const end = n >= 546,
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
    c.style.opacity = +(n >= [546, 552, 561, 570][i]);
    if (!i) c.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 546, 552)) + ")";
  });
}
