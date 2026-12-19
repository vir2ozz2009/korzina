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
const END = 1201,
  TOTAL = 1291;
const thumbs = (ids) => ids.map((id) => '<img alt="" id="' + id + '" src="assets/' + id + '.webp">').join("");
function screen(id, slabs, sheets = [], rail = []) {
  const pan = rail.length
    ? '<div class="pan" id="' +
      id +
      'Pan">' +
      rail.map((f) => '<img alt="" src="assets/' + f + '.webp">').join("") +
      "</div>"
    : "";
  const sheet = sheets.length
    ? '<div class="scrim" id="' + id + 'Dim"></div><div class="layer" id="' + id + 'Layer">' + thumbs(sheets) + "</div>"
    : "";
  phone(id, '<div class="view" id="' + id + 'View">' + thumbs(slabs) + pan + "</div>" + sheet);
}
screen("shop", ["off", "on"], ["open", "five"]);
screen("device", ["list", "cart", "regular", "selected", "done"], ["repeat", "sheet14", "sheet7"], ["cart", "regular"]);
phone("bot", chat);
screen("next", ["again", "discountTop", "discount"], [], ["discountTop", "discount"]);
for (const id of ["bot", "next"]) sel("#" + id + " .status span").textContent = "10:00";
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
el("saving").innerHTML =
  "<div><s>859 ₽</s></div>" +
  path("M2 12h19m-8-8 8 8-8 8", 67) +
  "<div><i>" +
  path("M5 12l5 5 9-11", 42).replace("1.9", "3") +
  "</i>816 ₽ <span>−5%</span></div>";
const taps = [
  [182, "shop", 195, 732],
  [237, "shop", 53, 458],
  [288, "shop", 195, 604],
  [481, "device", 313, 243],
  [524, "device", 195, 726],
  [674, "device", 350, 622],
  [723, "device", 49, 512],
  [777, "device", 195, 726],
  [1005, "bot", 184, 621],
  [1055, "next", 195, 726],
];
function touch(n) {
  ring.remove();
  const event = taps.find(([a]) => n >= a && n < a + 7.2);
  if (!event) return;
  const [a, id, x, y] = event,
    age = n - a,
    node = sel("#" + id + " .glass"),
    z = node.getBoundingClientRect().width / 390;
  const d = (120 - 40 * clamp(age / 4.5)) / z;
  Object.assign(ring.style, {
    left: x + "px",
    top: y + 54 + "px",
    width: d + "px",
    height: d + "px",
    borderWidth: 10 / z + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  node.append(ring);
}
function opening(n) {
  const blur = ease(n, 74, 78) - ease(n, 126, 135);
  style("weeks", {
    display: n < 147 ? "flex" : "none",
    transform: "translateY(" + -1860 * ease(n, 135, 147) + "px)",
    filter: blur > 0 ? "blur(" + 24 * blur + "px) brightness(" + (1 - 0.45 * blur) + ")" : "none",
  });
  for (let i = 0; i < 3; i++) {
    const a = i * 18 + 1;
    style("week" + i, {
      transform:
        "translate(" +
        (i === 0 ? 0 : -1060 * (1 - ease(n, a, a + 12))) +
        "px," +
        (i === 0 ? 513 * (1 - ease(n, 4, 19)) : 0) +
        "px)",
    });
  }
  style("tk", {
    opacity: clamp((n - 78) / 9) - clamp((n - 125) / 6),
    transform: "translateY(calc(-50% - " + 60 * ease(n, 125, 131) + "px))",
  });
}
function camera(n, id, from, to, zooms) {
  const visible = n >= from && n < to + 12 && n < END;
  show(id, visible);
  if (!visible) return;
  let dy = 1930 * (1 - ease(n, from, from + 12) - ease(n, to, to + 12)),
    z = 1;
  for (const [a, b, shift] of zooms) {
    const amount = ease(n, a, a + 15) - ease(n, b - 15, b);
    z += 0.6 * amount;
    dy += shift * amount;
  }
  style(id, { transform: "translateY(" + dy + "px) scale(" + scale * z + ")" });
}
function pages(id, active, old, progress = 1) {
  for (const image of el(id + "View").children) {
    if (image.tagName !== "IMG") continue;
    const here = image.id === active;
    Object.assign(image.style, {
      display: here || image.id === old ? "block" : "none",
      zIndex: here ? "2" : "0",
      transform: "translateX(" + (here ? 100 * (1 - progress) : 0) + "%)",
    });
  }
}
function modal(id, name, top, lift, cut = 0) {
  style(id + "Dim", { opacity: lift, clipPath: "inset(0 " + cut + "% 0 0)" });
  style(id + "Layer", {
    display: lift > 0 ? "block" : "none",
    transform: "translateY(" + (790 - top) * (1 - lift) + "px)",
    clipPath: "inset(" + top + "px " + cut + "% 0 0 round 24px 24px 0 0)",
  });
  for (const i of el(id + "Layer").children) show(i.id, i.id === name);
}
function scrollCart(n, id, start, end, distance) {
  show(id + "Pan", n > start && n < end);
  const t = distance * ease(n, start, end);
  const [upper, lower] = el(id + "Pan").children;
  upper.style.transform = "translateY(" + (-72 - t) + "px)";
  lower.style.transform = "translateY(" + (distance - 72 - t) + "px)";
}
function shot(n) {
  camera(n, "shop", 135, 385, [
    [196, 309, -246],
    [325, 384, -770],
  ]);
  camera(n, "device", 385, 879, [
    [398, 496, 377],
    [573, 841, -634 + 114 * (ease(n, 677, 692) - ease(n, 780, 795))],
  ]);
  camera(n, "bot", 879, 1008, [[893, 1009, -498]]);
  camera(n, "next", 1008, END, [[1090, 1216, -346]]);
  if (n >= 135 && n < 397) {
    pages("shop", n < 291 ? "off" : "on");
    modal("shop", n < 240 ? "open" : "five", 286, ease(n, 185, 197) - ease(n, 291, 303));
  }
  if (n >= 385 && n < 891) {
    const state = n >= 841 ? "done" : n >= 780 ? "selected" : n >= 588 ? "regular" : n >= 527 ? "cart" : "list";
    const travel = ease(n, 527, 537.5);
    pages("device", state, n >= 527 && n < 538 ? "list" : null, state === "cart" ? travel : 1);
    sel("#device .glass").style.background = state === "list" ? "linear-gradient(white 10%,#f3f3f3 15%)" : "#f3f3f3";
    scrollCart(n, "device", 568, 588, 185);
    if (n < 538) modal("device", "repeat", 396, ease(n, 484, 496), 100 * travel);
    else modal("device", n < 726 ? "sheet14" : "sheet7", 404, ease(n, 677, 689) - ease(n, 780, 792));
  }
  if (n >= 879 && n < 1020) {
    const p = ease(n, 889, 901);
    style("post", { opacity: p, transform: "translateY(" + 65 * (1 - p) + "px)" });
  }
  if (n >= 1008 && n < END) {
    pages(
      "next",
      n < 1058 ? "again" : n < 1098 ? "discountTop" : "discount",
      n >= 1058 && n < 1069 ? "again" : null,
      n < 1058 ? 1 : ease(n, 1058, 1068.5),
    );
    sel("#next .glass").style.background = n < 1058 ? "linear-gradient(#ababab 10%,white 20%)" : "#f3f3f3";
    scrollCart(n, "next", 1078, 1098, 215);
  }
  touch(n);
}
// Coordinates are in 390px component space. The overlay follows the camera.
function rect(id, x, y, w, h) {
  const r = sel("#" + id + " .glass").getBoundingClientRect(),
    s = r.width / 390;
  return { left: r.left + x * s, top: r.top + (y + 54) * s, width: w * s, height: h * s, s };
}
function fade(n, a, b) {
  return Math.min(clamp((n - a) / 7.5), clamp((b - n) / 6));
}
const lights = [
  [151, 186, "shop", 11, 706, 368, 52, 25],
  [216, 257, "shop", 18, 436, 70, 44, 23],
  [268, 292, "shop", 18, 580, 354, 48, 24],
  [302, 320, "shop", 12, 80, 366, 231, 23],
  [330, 384, "shop", 10, 651, 370, 107, 26],
  [402, 485, "device", 262, 218, 102, 49, 25],
  [581, 678, "device", 12, 584, 366, 76, 23],
  [706, 744, "device", 13, 490, 363, 45, 20],
  [792, 841, "device", 12, 584, 366, 76, 23],
  [1095, 1199, "next", 12, 414, 366, 158, 23],
];
// Each caption enters next to the control it explains. The last two show the same offer.
const hints = [
  [193, 284, "shop", 286, "Продавец задаёт скидку"],
  [402, 483, "device", 267, "Прошлый заказ<br>можно <b>повторить</b>", 313, true],
  [584, 673, "device", 584, "В корзине заказ можно<br><b>сделать регулярным</b>"],
  [905, 1002, "bot", 389, "Через 7 дней заказ можно<br>повторить <b>со скидкой 5%</b>"],
  [1102, 1197, "next", 414, ""],
];
function emphasis(n) {
  const light = lights.find(([a, b]) => n >= a && n < b);
  show("focus", !!light);
  if (light) {
    const [a, b, id, x, y, w, h, round] = light,
      r = rect(id, x, y, w, h);
    style("focus", {
      left: r.left + "px",
      top: r.top + "px",
      width: r.width + "px",
      height: r.height + "px",
      opacity: fade(n, a, b),
      borderRadius: r.s * round + "px",
      outlineColor: id === "next" ? "#13905b" : "#ff335f",
    });
  }
  show("emphasis", n >= 1099 && n < 1198);
  if (n >= 1099 && n < 1198) {
    const r = rect("next", 20, 454, 350, 30);
    style("emphasis", {
      left: r.left + "px",
      top: r.top + "px",
      width: r.width + "px",
      height: r.height + "px",
      opacity: fade(n, 1099, 1198),
    });
  }
  const hint = hints.find(([a, b]) => n >= a && n < b);
  for (const id of ["pa", "saving"]) style(id, { display: "none" });
  if (!hint) return;
  const [a, b, id, y, label, x = 195, below = false] = hint;
  const target = label ? "pa" : "saving";
  const r = rect(id, x, y, 0, 0);
  const anchor = id === "bot" ? sel(".message").getBoundingClientRect().top : r.top;

  if (label) {
    sel("#pa span").innerHTML = label;
    el("pa").classList.toggle("above", !below);
  }
  const node = el(target);
  node.style.display = "flex";
  const tip = r.left - 540 + node.offsetWidth / 2;
  node.style.setProperty("--tip", Math.max(54, Math.min(tip, node.offsetWidth - 54)) + "px");
  style(target, {
    zIndex: "8",
    opacity: fade(n, a, b),
    top: (below ? anchor + 35 : anchor - node.offsetHeight - 35) + "px",
    transform: "translateX(-50%) scale(" + (0.92 + 0.08 * clamp((n - a) / 7.5)) + ")",
  });
}
function frame(n) {
  const end = n >= END;
  const phase = 50 + 3.6 * Math.sin((Math.PI * Math.floor(n / 4) * 4) / 180);
  style("ground", {
    background: end ? "linear-gradient(#ff004d,#ff7a1a)" : "linear-gradient(#8ea2ff,#bb9fff " + phase + "%,#e79bff)",
  });
  show("scene", !end);
  opening(n);
  if (!end) shot(n);
  else ring.remove();
  emphasis(n);
  style("end", { opacity: +end });
  [...el("end").children].forEach((node, i) => {
    node.style.opacity = +(n >= END + [0, 6, 15, 24][i]);
    if (i === 0) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, END, END + 6)) + ")";
  });
}
