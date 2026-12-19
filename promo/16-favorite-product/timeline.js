// k is the output frame, n is the interface timeline. The holds leave
// the native buyer and seller gestures at their original speed.
const brandStart = 1506;
const holds = [
  [110, 60],
  [255, 150],
  [290, 60],
  [645, 45],
];
function uiFrame(k) {
  // Keep the existing profile and later gestures on their original UI clock.
  let n = Math.max(-120, k - 240);
  for (const [at, duration] of holds) n -= Math.min(duration, Math.max(0, n - at));
  return n;
}
const outputFrame = (n) => 240 + n + holds.reduce((delay, [at, duration]) => delay + (n > at ? duration : 0), 0);
const viewportTop = 52,
  buyer = 390 / 354;
const states = [
  [-120, "hero"],
  [-24, "home"],
  [96, "start", 1],
  [123, "pick", 1],
  [146, "type1"],
  [149, "type2"],
  [151, "type3"],
  [154, "type4"],
  [156, "type5"],
  [159, "type6"],
  [161, "type7"],
  [189, "confirm", 1],
  [237, "success", -1],
  [276, "s10"],
  [303, "s20"],
  [411, "sscope"],
  [504, "spicks"],
  [525, "sexpand"],
  [546, "sconfig"],
  [549, "sweek"],
  [585, "sterm"],
  [655, "sactive"],
  [738, "cart"],
];
const screens = states.map((s) => s[1]);
const sheets = ["sproducts", "sgranola", "smilk", "ssummary"];
const art = (s) => '<img id="' + s + '" alt="" src="assets/' + s + '.webp">';
phone(
  "device",
  '<div id="viewport">' +
    screens.map(art).join("") +
    '<div id="favorite" class="focus"></div><div id="benefit">−20%</div>' +
    '<div id="homeShade"></div><div id="homeFocus" class="focus"></div><div id="homeHint" class="note">Покупатель открывает<br>«Любимый товар» с главной</div>' +
    '<div id="chooseFocus" class="focus"></div><div id="simple" class="note">Выбрать любимый товар<br><strong>очень просто</strong></div>' +
    '<div id="chosen"></div><div id="priceFocus" class="focus"></div><div id="percent">−20%</div>' +
    '<div id="priceChange" class="note"><div class="amounts"><span id="oldPrice">450 ₽</span><span id="priceArrow"></span><strong id="newPrice">360 ₽</strong></div>' +
    '<div id="economy">Экономия <b>90 ₽</b></div></div>' +
    '<div id="draftMask" class="mask"></div><div id="draftFocus" class="focus"></div><div id="sellerIntro" class="note">Вы включаете акцию<br>в своём кабинете</div>' +
    '<div id="activeMask" class="mask"></div><div id="activeFocus" class="focus"></div><div id="enabled" class="note">Акция включена</div>' +
    '<div id="repeat" class="note"><span>Скидка на любимый товар</span><span>может стать поводом вернуться</span></div>' +
    '<div id="receipt"></div><div id="saving" class="focus"></div>' +
    '<i id="caret"></i><div id="pan">' +
    art("sscroll") +
    '</div></div><div id="shade"></div><div id="modal">' +
    sheets.map(art).join("") +
    '<div class="focus" id="publishFocus"></div></div>',
);
phone(
  "depart",
  '<img id="leaveHero" alt="" src="assets/hero.webp"><img id="leaveProfile" alt="" src="assets/success.webp"><img id="leaveActive" alt="" src="assets/sactive.webp">',
);
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
el("priceArrow").innerHTML = path("M3 12h18m-7-7 7 7-7 7", 26);

const taps = [
  [93, 207.375 * buyer, 78 * buyer],
  [120, 177 * buyer, 157.2 * buyer],
  [186, 275.6 * buyer, 231.2 * buyer],
  [234, 177 * buyer, 470.5 * buyer],
  [300, 56, 223],
  [408, 38, 353],
  [426, 195, 409],
  [450, 30, 430],
  [468, 30, 478],
  [501, 195, 730],
  [522, 348, 555],
  [546, 55, 497],
  [582, 55, 408],
  [618, 195, 652],
  [652, 195, 676],
];
function touches(n, k) {
  ring.remove();
  const tap = taps.find(([at]) => n >= at && n < at + 7);
  if (!tap) return;
  const [at, x, y] = tap,
    age = n - at;
  const zoom = at === 652 ? 1 + 0.6 * (1 - ease(k, 1207, 1222)) : 1;
  const d = (120 - 40 * clamp(age / 4.5)) / (scale * zoom);
  ring.style.borderWidth = 4 / zoom + "px";
  Object.assign(ring.style, {
    left: x + "px",
    top: viewportTop + y + "px",
    width: d + "px",
    height: d + "px",
    opacity: 0.6 * clamp((7 - age) / 2.5),
  });
  sel("#device .glass").append(ring);
}
function shot(n, k) {
  const i = states.findLastIndex(([at]) => n >= at),
    [at, name, slide] = states[i];
  const progress = slide ? ease(n, at, at + 10.5) : 1;
  const prev = progress < 1 ? states[i - 1][1] : null;
  for (const s of screens) {
    if (s !== prev && s !== name) {
      show(s, false);
      continue;
    }
    const current = s === name,
      top = slide === -1 ? !current : current;
    const dx =
      slide === -1
        ? current
          ? -25 * (1 - progress)
          : 100 * progress
        : current
          ? 100 * (1 - progress)
          : -25 * progress;
    style(s, {
      display: "block",
      transform: "translateX(" + dx + "%)",
      zIndex: top ? "1" : "0",
      boxShadow: top && progress < 1 ? "-1px 0 9px #0002" : "none",
    });
  }
  el("device").style.setProperty("--head", n >= 96 && n < 738 ? "#fff" : "#f3f3f3");
  const j = name.startsWith("type") ? +name.slice(4) : 0;
  const x = [60, 67.15, 77.3, 86.64, 96.41, 106.15, 115.66, 124.85][j];
  style("caret", {
    display: n >= 144 && n < 185 && (n < 157 || (n >= 163 && n < 176) || n >= 182) ? "block" : "none",
    left: (x + 1) * buyer + "px",
    top: 135.8 * buyer + "px",
  });
  const offset = ease(n, 525, 546) * 705;
  show("pan", n > 525 && n < 546);
  style("sscroll", { top: -72 - offset + "px" });
  const summary = n >= 621;
  const lift = summary ? ease(n, 621, 633) - ease(n, 655, 667) : ease(n, 429, 441) - ease(n, 504, 516);
  const choice = summary ? "ssummary" : n >= 471 ? "smilk" : n >= 453 ? "sgranola" : "sproducts";
  const cut = summary ? 363 : 272;
  style("shade", { opacity: lift });
  style("modal", {
    display: lift > 0 ? "block" : "none",
    clipPath: "inset(" + cut + "px 0 0 round 24px 24px 0 0)",
    transform: "translateY(" + (792 - cut) * (1 - lift) + "px)",
  });
  for (const s of sheets) show(s, s === choice);
  touches(n, k);
}
function focusDetails(k) {
  const button = ease(k, 102, 112) - ease(k, 193, 203);
  const benefit = ease(k, 125, 136) - ease(k, 193, 203);
  const home = ease(k, 237, 249) - ease(k, 331, 336);
  const hint = ease(k, 243, 255) - ease(k, 316, 326);
  style("homeShade", { opacity: hint });
  style("homeFocus", { opacity: home });
  style("homeHint", { opacity: hint, transform: "translateY(" + (1 - hint) * 6 + "px)" });
  const simple = ease(k, 349, 360) - ease(k, 413, 422);
  const chooseFocus = ease(k, 351, 361) - ease(k, 420, 423);
  style("simple", { opacity: simple, transform: "scale(" + (0.93 + 0.07 * simple) + ")" });
  style("chooseFocus", { opacity: chooseFocus });
  const selected = ease(k, 552, 565) - ease(k, 707, 719);
  const current = ease(k, 553, 566) - ease(k, 704, 716);
  const percent = ease(k, 560, 571) - ease(k, 703, 713);
  const callout = ease(k, 566, 577) - ease(k, 703, 713);
  const reduced = ease(k, 572, 583);
  const saved = ease(k, 577, 588);
  style("success", { filter: selected > 0 ? "blur(" + selected * 3.3 + "px)" : "none" });
  style("chosen", { opacity: selected });
  style("priceFocus", { opacity: current });
  style("percent", { opacity: percent, transform: "scale(" + (0.7 + 0.3 * percent) + ")" });
  style("priceChange", { opacity: callout, transform: "scale(" + (0.92 + 0.08 * callout) + ")" });
  el("oldPrice").style.setProperty("--strike", ease(k, 570, 579));
  style("priceArrow", { opacity: reduced });
  style("newPrice", { opacity: reduced, transform: "translateX(" + -9 * (1 - reduced) + "px)" });
  style("economy", { opacity: saved, transform: "translateY(" + 7 * (1 - saved) + "px)" });
  const sellerIntro = ease(k, 739, 749) - ease(k, 796, 806);
  const publish = ease(k, 1152, 1164) - ease(k, 1207, 1213);
  const active = ease(k, 1224, 1235) - ease(k, 1279, 1289);
  for (const [id, mask, amount] of [
    ["s10", "draftMask", sellerIntro],
    ["sactive", "activeMask", active],
  ]) {
    style(id, { filter: amount > 0 ? "blur(" + amount * 3.3 + "px)" : "none" });
    style(mask, { opacity: amount });
  }
  style("draftFocus", { opacity: sellerIntro });
  style("sellerIntro", { opacity: sellerIntro, transform: "translateY(" + 5 * (1 - sellerIntro) + "px)" });
  style("publishFocus", { opacity: publish });
  style("activeFocus", { opacity: active });
  style("enabled", { opacity: active, transform: "translateY(" + -5 * (1 - active) + "px)" });
  const receipt = ease(k, 1321, 1334) - ease(k, 1485, 1497);
  const saving = ease(k, 1327, 1336) - ease(k, 1485, 1497);
  const repeat = ease(k, 1340, 1351) - ease(k, 1480, 1490);
  style("repeat", { opacity: repeat, transform: "scale(" + (0.93 + 0.07 * repeat) + ")" });
  style("favorite", {
    opacity: button,
    transform: "scale(" + (1 + 0.045 * (1 - button)) + ")",
  });
  style("benefit", { opacity: benefit, transform: "scale(" + (0.85 + 0.15 * benefit) + ")" });
  style("receipt", { opacity: receipt });
  style("saving", { opacity: saving });
}
function camera(n, k) {
  const hold = (from, to) => ease(n, from, from + 15) - ease(n, to - 15, to);
  const price = ease(k, 92, 107) - ease(k, 196, 211),
    shop = ease(k, 235, 250) - ease(k, 318, 333),
    choosing = ease(k, 348, 363) - ease(k, 405, 420),
    selected = ease(k, 551, 566) - ease(k, 706, 721),
    cart = ease(k, 1319, 1334) - ease(k, 1484, 1499),
    discount = hold(324, 384),
    draft = ease(k, 738, 753) - ease(k, 794, 809),
    summary = ease(k, 1139, 1154) - ease(k, 1207, 1222),
    active = ease(k, 1222, 1237) - ease(k, 1277, 1292);
  const size = scale * (1 + 0.6 * (price + shop + draft + discount + summary + active + cart + selected + choosing));
  const x = 0;
  const y =
    -477 * price +
    330 * shop +
    285 * discount +
    300 * draft +
    340 * active -
    475 * summary -
    309 * cart -
    35 * selected +
    327 * choosing;
  const scene = [-24, 276, 738].find((at) => n >= at && n < at + 12);
  const f = scene ? ease(n, scene, scene + 12) : 1;
  const step = 1920;
  style("device", { transform: "translate(" + x + "px," + (y + step * (1 - f)) + "px) scale(" + size + ")" });
  show("depart", !!scene);
  if (scene) {
    show("leaveHero", scene === -24);
    show("leaveProfile", scene === 276);
    show("leaveActive", scene === 738);
    style("depart", { transform: "translateY(" + -step * f + "px) scale(" + scale + ")" });
    sel("#depart .glass").style.background = scene !== -24 ? "linear-gradient(white 0 54px,#f3f3f3 54px)" : "#f3f3f3";
  }
}
const hints = [
  [324, 384, "Вы задаёте скидку", 54, 161, true],
  [450, 498, "Вы выбираете товары", 83, 262, true],
  [546, 608, "Вы решаете, как часто\nможно менять товар", 60, 519, false],
];
function caption(n) {
  const hint = hints.find(([a, b]) => n >= a && n < b);
  if (!hint) {
    style("pa", { opacity: 0 });
    return;
  }
  const [a, b, label, x, y, above] = hint;
  const r = el("viewport").getBoundingClientRect(),
    k = r.width / 390;
  const entry = clamp((n - a) / 7.5);
  sel("#pa span").textContent = label;
  el("pa").classList.toggle("above", above);
  el("pa").classList.toggle("multiline", label.includes("\n"));
  const w = el("pa").offsetWidth,
    anchor = r.left + x * k;
  const left = Math.max(50, Math.min(540 - w / 2, anchor - 76));
  el("pa").style.setProperty("--tip", anchor - left + "px");
  style("pa", {
    left: left + "px",
    top: r.top + y * k + (above ? -158 : 34) + "px",
    opacity: Math.min(entry, clamp((b - n) / 6)),
    transform: "scale(" + (0.92 + 0.08 * entry) + ")",
  });
}
function frame(k) {
  const n = uiFrame(k);
  const end = k >= brandStart;
  const phase = 50 + 3.6 * Math.sin((Math.PI * k) / 180);
  const lift = ease(k, 66, 78);
  const brand = "linear-gradient(#ff004d,#ff7a1a)";
  const peach = "linear-gradient(#ff8fa3,#ffaa97 " + phase + "%,#ffc48a)";
  style("ground", { background: end || k < 78 ? brand : peach });
  style("scene", {
    display: !end && k >= 66 ? "block" : "none",
    background: k < 78 ? peach : "transparent",
    transform: k < 78 ? "translateY(" + 1920 * (1 - lift) + "px)" : "none",
  });
  if (!end) {
    shot(n, k);
    camera(n, k);
    focusDetails(k);
    caption(n);
  } else {
    style("pa", { opacity: 0 });
    ring.remove();
  }
  style("title", { opacity: k < 78 ? 1 : 0, transform: "translateY(" + -1920 * lift + "px)" });
  style("mark", { transform: "scale(" + (0.81 + 0.19 * ease(k, 0, 11)) + ")" });
  style("end", { opacity: +end });
  [...el("end").children].forEach((node, i) => {
    node.style.opacity = +(k >= brandStart + [0, 6, 15, 24][i]);
    if (i === 0) node.style.transform = "scale(" + (0.8 + 0.2 * ease(k, brandStart, brandStart + 6)) + ")";
  });
}
