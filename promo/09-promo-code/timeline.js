// Times are absolute, at 30 fps including the 36-frame opening question.
const seq = (name, count) => Array.from({ length: count }, (_, i) => name + i);
const shots = {
  intro: seq("cart", 7),
  seller: [
    "sList",
    "sForm",
    "sName",
    "sAmount",
    "sFirst",
    "sDone",
    "sRate",
    "sWho",
    "sWho1",
    "sWhen",
    "sWhen1",
    "sSummary",
    "demoCart",
    ...seq("sCode", 6),
    ...seq("sMin", 5),
  ],
  publish: ["tSummary", "tActive"],
  buyer: seq("tall", 7),
};
for (const [id, images] of Object.entries(shots)) {
  phone(
    id,
    '<div class="view">' +
      images.map((s) => '<img id="' + s + '" alt="" src="assets/' + s + '.webp">').join("") +
      '<div class="pad"></div><i class="caret"></i>' +
      '<div class="amount"><s>1 870 ₽</s><b><em>1 870 ₽</em><em>1 683 ₽</em></b></div></div>',
  );
}
for (const id of ["publish", "buyer"]) el(id).classList.add("pair");
phone("channel", el("telegram").innerHTML);
sel(".back").innerHTML = path("M15 4l-8 8 8 8", 28).replace("1.9", "2.5");
sel(".bar i").innerHTML = path("M20 11a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM17.5 17l5 5", 22);
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
function rect(id) {
  return sel("#" + id + " .view").getBoundingClientRect();
}
function local(id, x, y) {
  const r = rect(id);
  return [r.left + (x * r.width) / 390, r.top + (y * r.width) / 390];
}
const taps = [
  [108, "seller", 319, 182],
  [121, "seller", 284, 178],
  [156, "seller", 145, 178],
  [186, "seller", 80, 566],
  [216, "seller", 284, 691],
  [230, "seller", 43, 433],
  [246, "seller", 64, 600],
  [258, "seller", 284, 658],
  [270, "seller", 195, 732],
  [284, "seller", 195, 726],
  [414, "publish", 195, 664],
];
function touches(n) {
  ring.remove();
  const k = taps.find(([f]) => n >= f && n < f + 7.2);
  if (!k) return;
  const [at, id, x, y] = k;
  const [left, top] = local(id, x, y),
    age = n - at;
  const d = 120 - 40 * clamp(age / 4.5);
  Object.assign(ring.style, {
    left: left + "px",
    top: top + "px",
    width: d + "px",
    height: d + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  el("scene").appendChild(ring);
}
function init(id) {
  for (const im of shots[id]) show(im, false);
  for (const node of el(id).querySelectorAll(".caret,.pad,.amount")) node.style.display = "none";
}
function draw(id, z = 0, dx = 0, dy = 0, clip = "none", opacity = 1) {
  style(id, {
    display: "block",
    zIndex: z,
    transform: "translate(" + dx + "px," + dy + "px)",
    clipPath: clip,
    opacity,
  });
}
function caret(id, x, y, h = 19) {
  Object.assign(sel("#" + id + " .caret").style, {
    display: "block",
    left: x + "px",
    top: y + "px",
    height: h + "px",
  });
}
function extension(id, y, color = "white") {
  Object.assign(sel("#" + id + " .pad").style, {
    display: "block",
    background: color,
    transform: "translateY(" + y + "px)",
  });
}
function count(n, start, num) {
  return Math.min(num, Math.max(0, 1 + Math.floor((n - start) / 2.5)));
}
function cartShot(n, dual) {
  const id = dual ? "buyer" : "intro";
  init(id);
  const elapsed = n - (dual ? 438 : 42),
    k = count(elapsed, 2, 5);
  const applied = elapsed >= 24;
  const screen = (dual ? "tall" : "cart") + (applied ? 6 : k);
  draw(screen);
  // Submit from the input field, following the form's native Enter path.
  if (!applied && ((elapsed >= 0 && elapsed <= 16) || (elapsed < 0 && (elapsed + 63) % 25 < 13))) {
    const x = (dual ? [39, 50, 60, 71, 83, 94] : [38, 49, 58, 69, 80, 92])[k];
    caret(id, x, dual ? 564.37 : 463, 17);
  }
  if (!applied) return;
  const p = ease(elapsed, 24, 36);
  const amount = sel("#" + id + " .amount");
  Object.assign(amount.style, { display: "flex", top: (dual ? 759 : 653) + "px" });
  const old = amount.querySelector("s");
  old.style.setProperty("--strike", clamp((elapsed - 24) / 8));
  old.style.opacity = clamp((elapsed - 24) / 4);
  old.style.transform = "translateX(" + 20 * (1 - p) + "px)";
  const [a, b] = amount.querySelectorAll("em");
  a.style.transform = "translateY(" + -26 * p + "px)";
  b.style.transform = "translateY(" + 26 * (1 - p) + "px)";
}
function sheet(which, y, n, inAt, outAt) {
  const pos = (790 - y) * (1 - ease(n, inAt, inAt + 12) + ease(n, outAt, outAt + 12));
  draw(which, 3, 0, pos, "inset(" + y + "px 0 0 0 round 23px 23px 0 0)");
  extension("seller", pos);
  return pos;
}
function sellerShot(n) {
  init("seller");
  const glass = sel("#seller .glass");
  glass.style.background = n >= 295 ? "#f3f3f3" : "linear-gradient(white 121px,#f3f3f3 121px)";
  if (n < 122) draw("sList", 0, 0, 0, "inset(0 0 9px 0)");
  if (n >= 111 && n < 298) {
    const base = n < 144 ? "sForm" : n < 205 ? "sName" : n < 234 ? "sAmount" : n < 261 ? "sFirst" : "sDone";
    draw(base, 1, 390 * (1 - ease(n, 111, 121.5)), 0, "inset(0 0 11px 0)");
  }
  if (n >= 124 && n < 156) {
    const k = count(n, 129, 5);
    const y = sheet("sCode" + k, 483, n, 124, 144);
    if (n >= 132 && n < 146) caret("seller", [36, 46.56, 56.23, 68.03, 79.95, 91.59][k] + 0.6, 598 + y, 20);
  }
  if (n >= 159 && n < 186) sheet("sRate", 379, n, 159, 174);
  if (n >= 189 && n < 216) {
    const k = count(n, 196, 4);
    const y = sheet("sMin" + k, 455, n, 189, 204);
    if (n >= 196 && n < 207) caret("seller", [178.59, 220.27, 232.26, 245.62, 259.1][k] + 1, 584 + y, 41);
  }
  if (n >= 219 && n < 246) sheet(n < 233 ? "sWho" : "sWho1", 276, n, 219, 234);
  if (n >= 249 && n < 273) sheet(n < 261 ? "sWhen" : "sWhen1", 475, n, 249, 261);
  if (n >= 273 && n < 298) {
    if (n < 285) sheet("sSummary", 168, n, 273, 1000);
    else {
      draw("sSummary", 3);
      extension("seller", 0);
    }
    if (n >= 285 && n < 293) glass.style.background = "linear-gradient(#aaa 121px,#a2a2a2 121px)";
  }
  if (n >= 287) {
    draw("demoCart", 4, 390 * (1 - ease(n, 287, 297.5)));
    if (n > 292) extension("seller", 0, "#f3f3f3");
  }
}
const upper = el("tSummary").cloneNode();
upper.id = "publishBackdrop";
sel("#publish .view").append(upper);
function activate(n) {
  show("publishBackdrop", false);
  init("publish");
  const p = ease(n, 417, 429);
  draw("tActive");
  if (n < 429) {
    draw("publishBackdrop", 2, 0, 0, "inset(0 0 599px 0)", 1 - p);
    const slide = 622 * p;
    draw("tSummary", 3, 0, slide, "inset(274px 0 0 round 24px 24px 0 0)");
    extension("publish", slide);
    sel("#publish .glass").style.background =
      "linear-gradient(rgb(" +
      Math.round(169 + 86 * p) +
      " " +
      Math.round(169 + 86 * p) +
      " " +
      Math.round(169 + 86 * p) +
      ") 121px,#f3f3f3 121px)";
  } else sel("#publish .glass").style.background = "linear-gradient(white 121px,#f3f3f3 121px)";
}
const single = 1500 / 870,
  pair = 1180 / 976,
  shift = 20 + 208 * pair;
function place(id, x, y, s) {
  style(id, { transform: "translate(" + x + "px," + y + "px) scale(" + s + ")" });
}
function camera(n) {
  const dolly = (from, to) => ease(n, from, from + 15) - ease(n, to - 15, to);
  const a = ease(n, 96, 108),
    b = ease(n, 396, 408),
    c = ease(n, 546, 558);
  const one = dolly(306, 384),
    two = dolly(474, 534);
  const intro = n < 108,
    seller = n >= 96 && n < 408,
    duo = n >= 396 && n < 558,
    post = n >= 546;
  for (const [id, on] of Object.entries({ intro, seller, publish: duo, buyer: duo, channel: post })) show(id, on);
  if (intro) {
    cartShot(n, false);
    place("intro", 0, -1960 * a, single);
  }
  if (seller) {
    sellerShot(n);
    place("seller", 0, 1960 * (1 - a - b) - 692 * one, single * (1 + 0.6 * one));
  }
  if (duo) {
    activate(n);
    cartShot(n, true);
    const travel = 1960 * (1 - b - c) - 462 * two;
    place("publish", -shift - (395 + 1.2 * shift) * two, travel, pair * (1 + 0.6 * two));
    place("buyer", shift - shift * two, travel, pair * (1 + 0.6 * two));
  }
  if (post) place("channel", 0, 1960 * (1 - c), single);
}
function captions(n) {
  const isForm = n >= 156 && n < 264,
    isPrice = n >= 474 && n < 534;
  if (!isForm && !isPrice) {
    style("pa", { opacity: 0 });
    return;
  }
  const [start, stop] = isForm ? [156, 264] : [474, 534];
  const [x, y] = isForm ? local("seller", 190, 139) : local("buyer", 280, 785);
  const entry = clamp((n - start) / 7.5),
    alpha = Math.min(entry, clamp((stop - n) / 6));
  const hint = el("pa");
  sel("#pa span").textContent = isForm ? "Условия задаёте вы" : "Сразу на витрине";
  hint.classList.toggle("above", isForm);
  const w = hint.offsetWidth;
  const left = isForm ? 540 - w / 2 : Math.min(1036 - w, Math.max(44, local("buyer", 195, 0)[0] - 0.5 * w));
  hint.style.setProperty("--tip", x - left + "px");
  style("pa", {
    left: left + "px",
    top: (isForm ? y - 28 - hint.offsetHeight : y + 26) + "px",
    opacity: alpha,
    transform: "scale(" + (0.92 + 0.08 * entry) + ")",
  });
}
function frame(n) {
  const end = n >= 606,
    t = n / 30;
  const phase = 50 + 5 * Math.sin((Math.PI * n) / 180);
  style("ground", {
    background: end
      ? "linear-gradient(#ff004d,#ff7a1a)"
      : "linear-gradient(#8ea2ff,#bb9fff " + phase + "%,#e79bff)",
  });
  show("scene", !end);
  if (!end) {
    camera(n);
    touches(n);
    captions(n);
  } else {
    ring.remove();
    style("pa", { opacity: 0 });
  }
  const focus = ease(t, 0.95, 1.2);
  style("intro", {
    filter: n < 36 ? "blur(" + 10 * (1 - focus) + "px) brightness(" + (0.55 + 0.45 * focus) + ")" : "none",
  });
  style("title", {
    opacity: Math.min(clamp((t - 0.12) / 0.3), clamp((1.1 - t) / 0.2)),
    transform: "translateY(calc(-50% - " + 60 * ease(t, 0.9, 1.1) + "px))",
  });
  style("end", { opacity: +end });
  [...el("end").children].forEach((node, i) => {
    node.style.opacity = +(n >= [606, 612, 621, 630][i]);
    if (i === 0) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 606, 612)) + ")";
  });
}
