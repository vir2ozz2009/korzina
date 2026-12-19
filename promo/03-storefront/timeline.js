const el = (id) => document.getElementById(id),
  scale = 1500 / 870;
const path = (d, s = 24) =>
  '<svg viewBox="0 0 24 24" width="' +
  s +
  '" height="' +
  s +
  '" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  d +
  '"/></svg>';
function phone(id, html) {
  el("scene").insertAdjacentHTML(
    "beforeend",
    '<div class="phone" id="' +
      id +
      '"><i class="side"></i><div class="glass">' +
      html +
      '<div class="status"><span>9:41</span><svg width="81" height="17" viewBox="0 0 81 17" fill="currentColor"><path d="M0 10h3v5H0zm5-3h3v8H5zm5-3h3v11h-3zm5-3h3v14h-3z"/><path d="M24 6q9-8 18 0m-15 3q6-5 12 0m-9 3q3-3 6 0" stroke="currentColor" fill="none" stroke-width="2.4"/><circle cx="33" cy="14" r="1.2"/><rect x="49" y="2" width="26" height="13" rx="4" stroke="currentColor" fill="none"/><rect x="51" y="4" width="22" height="9" rx="2"/><rect x="77" y="6" width="2" height="5" rx="1"/></svg></div><div class="island"></div><div class="handle"></div></div></div>',
  );
}

const topBar =
  '<div class="mini"><div class="panel telegram">Закрыть<strong>Лавка у Марины</strong>' +
  path("M2 12a10 10 0 0 1 20 0a10 10 0 0 1-20 0M7 12h.1M12 12h.1M17 12h.1") +
  "</div></div>";

const clamp = (x) => Math.min(1, Math.max(0, x));
function ease(t, a, b) {
  const x = clamp((t - a) / (b - a));
  if (x === 0 || x === 1) return x;
  let lo = 0,
    hi = 1,
    m;
  for (let i = 0; i < 17; i++) {
    m = (lo + hi) / 2;
    if (3 * m * (1 - m) * (0.65 * (1 - m) + 0.35 * m) + m ** 3 < x) lo = m;
    else hi = m;
  }
  return m * m * (3 - 2 * m);
}
function visible(id, show) {
  el(id).style.visibility = show ? "visible" : "hidden";
}
const sel = (q) => document.querySelector(q);

sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const doubleScale = 500 / 416;
const shots = Object.create(null);
const hueNames = targets.colors.map((_, i) => "hue" + i);
const colorNames = targets.colors.map((_, i) => "color" + i);
const forms = Array.from({ length: 20 }, (_, i) => "form" + (i - 1));
function make(id, files) {
  phone(
    id,
    topBar.replace("Лавка у Марины", id === "left" ? "Korzina" : "Лавка у Марины") +
      '<div class="screen"></div>',
  );
  if (["left", "right"].includes(id)) el(id).classList.add("dual");
  const host = sel("#" + id + " .screen");
  for (const key of files) {
    const img = new Image();
    img.src = "frames/" + key + ".png";
    host.append(img);
    shots[key] = img;
    img.style.display = "none";
  }
}
make("hero", ["heroraspberry", "heroherb", "herosea"]);
make("left", [
  "theme",
  "green",
  ...colorNames,
  "categories",
  "categoriesOff",
  "brands",
  "brandsOff",
  ...forms,
  "pick1",
  "pick2",
]);
make("right", [
  "start",
  "herb",
  ...hueNames,
  "home1",
  "home2",
  "home3",
  "long1",
  "long2",
  "lower1",
  "lower2",
]);
make("last", ["shop", "detail"]);
sel("#left .screen").insertAdjacentHTML("beforeend", '<i id="cursor"></i><div id="progress"><i></i></div>');
sel(".ok").innerHTML = path("M4 12l5 5L20 6", 48);
const circle = document.createElement("div");
circle.id = "ring";
el("scene").appendChild(circle);
const catCut = document.createElement("div");
sel("#right .screen").append(catCut);
catCut.style.cssText =
  "position:absolute;left:0;right:0;top:164px;height:122px;overflow:hidden;background:#f3f3f3";
const tiles = targets.cats.map(([x, y, w, h], i) => {
  const item = document.createElement("div");
  catCut.append(item);
  item.style.cssText =
    "position:absolute;top:0;height:122px;overflow:hidden;transform-origin:left;width:" + w + "px";
  const img = new Image();
  img.src = shots.hue10.src;
  img.style.cssText = "left:" + -x + "px;top:" + -y + "px";
  item.append(img);
  return item;
});
const fixedBar = document.createElement("div");
fixedBar.style.cssText = "position:absolute;inset:0;clip-path:inset(790px 222.05px 14px 12px round 26px)";
sel("#right .screen").append(fixedBar);
const barImage = new Image();
barImage.src = shots.home1.src;
fixedBar.append(barImage);
const fixedCart = fixedBar.cloneNode(true);
fixedCart.style.clipPath = "inset(790px 12px 14px 179.95px round 26px)";
fixedBar.parentElement.append(fixedCart);
function shot(key, alpha = 1, x = 0, y = 0, z = 1, clip = "none") {
  const s = shots[key].style;
  s.display = "block";
  s.opacity = alpha;
  s.transform = "translate(" + x + "px," + y + "px)";
  s.zIndex = z;
  s.clipPath = clip;
}
function blend(key1, key2, r) {
  if (r < 1) shot(key1);
  if (r > 0) shot(key2, r, 0, 0, 2);
}
function move(id, x, y, s) {
  el(id).style.transform = "translate(" + x + "px," + y + "px) scale(" + s + ")";
}
const pink = ["#FF004D", "#FF7A1A"],
  green = ["#14824A", "#70CB78"],
  sea = ["#1256BF", "#47B6EC"];
function mix(a, b, t) {
  return a.map(
    (hex, k) =>
      "#" +
      [1, 3, 5]
        .map((j) =>
          Math.round((1 - t) * parseInt(hex.slice(j, j + 2), 16) + t * parseInt(b[k].slice(j, j + 2), 16))
            .toString(16)
            .padStart(2, "0"),
        )
        .join(""),
  );
}
function palette(t) {
  let c = mix(pink, green, ease(t, 0.5, 0.8));
  c = mix(c, sea, ease(t, 1.2, 1.5));
  c = mix(c, pink, ease(t, 1.9, 2.2));
  c = mix(c, green, ease(t, 3.3, 3.6));
  if (t >= 4.5 && t < 22) {
    const p = clamp((t - 5) / 1.4) * 10,
      i = Math.min(Math.floor(p), 9);
    const shade = (k) => [targets.colors[k], mix([targets.colors[k]], ["#BEFFC4"], 0.47)[0]];
    c = mix(green, mix(shade(i), shade(i + 1), p - i), ease(t, 4.5, 5));
  }
  return t >= 22 ? pink : c;
}
function ground(sec, t) {
  const [a, b] = palette(t);
  const mid = mix([a], [b], 0.5)[0],
    offset = 3.6 * Math.sin((Math.PI * sec) / 6);
  el("ground").style.background =
    "linear-gradient(" + a + " 0%," + mid + " " + (50 + offset) + "%," + b + " 100%)";
}
function tint(t) {
  if (t < 3.3) {
    shot("theme");
    shot("start");
  } else if (t < 4.5) {
    shot("green");
    blend("start", "herb", ease(t, 3.3, 3.6));
  } else if (t < 5) {
    shot("color0");
    blend("herb", "hue0", ease(t, 4.5, 5));
  } else {
    const p = 10 * clamp((t - 5) / 1.4),
      i = Math.min(Math.floor(p), 9);
    shot(colorNames[Math.round(p)]);
    blend(hueNames[i], hueNames[i + 1], p - i);
  }
}
const shadeLayer = document.createElement("div");
shadeLayer.style.cssText = "position:absolute;inset:0;z-index:7;background:rgba(24,24,27,.4);opacity:0";
sel("#left .screen").append(shadeLayer);
function seller(t) {
  shadeLayer.style.opacity = 0;
  if (t < 7.35) tint(t);
  if (t >= 7 && t < 9.35)
    shot(t < 7.9 ? "categories" : "categoriesOff", 1, 390 * (1 - ease(t, 7, 7.35)), 0, 3);
  if (t >= 9 && t < 12.35) shot(t < 10.1 ? "brands" : "brandsOff", 1, 390 * (1 - ease(t, 9, 9.35)), 0, 4);
  if (t < 12) return;
  const n = t < 12.7 ? -1 : t >= 15.88 ? 18 : Math.min(17, Math.floor(Math.max(0, t - 13.6) * 12 + 0.0001));
  shot("form" + n, 1, 390 * (1 - ease(t, 12, 12.35)), 0, 5);
  if (t >= 12.7 && t < 13.3) {
    visible("progress", true);
    sel("#progress i").style.width = ((t - 12.7) / 0.6) * 100 + "%";
  }
  if (t >= 13.6 && t < 15.05 && Math.cos((t - 13.6) * Math.PI * 2.6) > -0.25) {
    const [x, y] = targets.caret[n];
    visible("cursor", true);
    el("cursor").style.left = x + "px";
    el("cursor").style.top = y - 10 + "px";
  }
  if (t >= 14.9 && t < 16.18) {
    const a = ease(t, 14.9, 15.3) - ease(t, 15.78, 16.18);
    shot(t < 15.4 ? "pick1" : "pick2", 1, 0, 438 * (1 - a), 8, "inset(414px 0 0 round 24px 24px 0 0)");
    shadeLayer.style.opacity = a;
  }
}
function buyer(t) {
  if (t < 7.35) return;
  if (t < 8) {
    shot("hue10");
    return;
  }
  if (t < 8.3) {
    const q = ease(t, 8, 8.3);
    shot("home1");
    catCut.style.display = "block";
    catCut.style.zIndex = 5;
    tiles.forEach((item, i) => {
      const x = targets.cats[i][0],
        end = targets.after[Math.min(i, 3)];
      item.style.transform =
        "translateX(" + (x + (end - x) * q) + "px) scaleX(" + (i === 3 ? 1 - q : 1) + ")";
    });
  } else if (t < 8.95) shot("home1");
  else if (t < 11.98) {
    const d = targets.scroll * ease(t, 8.95, 9.56) - 200 * ease(t, 10.2, 10.53) - 200 * ease(t, 11.36, 11.98);
    shot("long1", 1, 0, -d, 1, "inset(0 0 " + 200 * ease(t, 10.2, 10.5) + "px 0)");
    if (t >= 10.2) shot("long2", ease(t, 10.2, 10.46), 0, -d, 2);
    for (const node of [fixedBar, fixedCart]) {
      node.style.display = "block";
      node.style.zIndex = 6;
    }
  } else if (t < 17) shot("home2");
  else shot("home3");
}
function point(id, key) {
  const rect = sel("#" + id + " .screen").getBoundingClientRect(),
    s = rect.width / 390;
  return [rect.x + s * targets[key][0], rect.y + s * targets[key][1]];
}
function tip(t, start, end, key, label, left) {
  const node = el("pa"),
    [x, y] = point("left", key);
  const p = clamp((t - start) / 0.25),
    q = clamp((end - t) / 0.2);
  node.style.setProperty("--x", left + "px");
  node.style.setProperty("--pin", x - left + "px");
  node.style.top = y - (key === "color" ? 200 : 184) + "px";
  node.style.transform = "scale(" + (0.92 + 0.08 * p) + ")";
  sel("#pa span").textContent = label;
  node.style.opacity = Math.min(p, q);
}
function frame(i) {
  const sec = i / 30,
    t = (i - 36) / 30;
  ground(sec, t);
  Object.values(shots).forEach((img) => (img.style.display = "none"));
  for (const item of [fixedBar, fixedCart, catCut]) item.style.display = "none";
  for (const key of ["progress", "cursor"]) {
    visible(key, false);
    el(key).style.zIndex = 6;
  }
  visible("hero", t < 2.82);
  visible("left", t >= 2.82 && t < 18.4);
  visible("right", t >= 2.82 && t < 18.4);
  visible("last", t >= 18.4 && t < 22);
  const intro = 1 - clamp((sec - 0.95) / 0.25),
    up = clamp((sec - 0.9) / 0.2);
  el("scene").style.filter = intro
    ? "blur(" + intro * 31 + "px) brightness(" + (1 - 0.45 * intro) + ")"
    : "none";
  el("title").style.opacity = Math.min(clamp((sec - 0.12) / 0.3), 1 - up);
  el("title").style.transform = "translateY(calc(-50% - " + up * 60 + "px))";
  el("pa").style.opacity = 0;
  if (t < 2.82) {
    move("hero", 0, -1900 * ease(t, 2.42, 2.82), scale);
    if (t < 1.2) blend("heroraspberry", "heroherb", ease(t, 0.5, 0.8));
    else if (t < 1.9) blend("heroherb", "herosea", ease(t, 1.2, 1.5));
    else blend("herosea", "heroraspberry", ease(t, 1.9, 2.2));
  } else if (t < 18.4) {
    const shift = 1590 * (1 - ease(t, 2.82, 3.22)) - 1680 * ease(t, 18, 18.4);
    move("left", -270, shift, doubleScale);
    move("right", 270, shift, doubleScale);
    seller(t);
    buyer(t);
    if (t >= 5 && t <= 6.4) tip(t, 5, 6.4, "color", "Свой цвет", 26);
    if (t >= 7.8 && t <= 9) tip(t, 7.8, 9, "categories", "Скрыть раздел", 18);
  } else if (t < 22) {
    const zoom = ease(t, 19.6, 20.1) - ease(t, 21.1, 21.6);
    const [x, y] = targets.product;
    move(
      "last",
      zoom * Math.min(114, (195 - x) * scale * 1.6),
      1710 * (1 - ease(t, 18.4, 18.8)) + zoom * ((334 - y) * scale * 1.6 - 172),
      scale * (1 + 0.6 * zoom),
    );
    if (t < 19.25) shot("shop");
    if (t >= 18.9) shot("detail", 1, 390 * (1 - ease(t, 18.9, 19.25)), 0, 2);
  }
  circle.style.display = "none";
  for (const [start, key] of [
    [3.2, "green"],
    [4.4, "color"],
    [7.8, "categories"],
    [10, "brands"],
    [12.6, "photo"],
    [15.3, "berry"],
    [16.6, "save"],
    [18.8, "tile"],
  ]) {
    if (t < start || t >= start + 0.2) continue;
    const [x, y] = point(key === "tile" ? "last" : "left", key),
      u = clamp((t - start) / 0.15),
      d = 120 - 40 * u;
    Object.assign(circle.style, {
      display: "block",
      left: x + "px",
      top: y + "px",
      width: d + "px",
      height: d + "px",
      opacity: 0.6 * (1 - clamp((t - start - 0.1) / 0.1)),
    });
  }
  el("end").style.opacity = t >= 22 ? 1 : 0;
  Array.from(el("end").children).forEach((o, j) => {
    const start = 22 + [0, 0.2, 0.5, 0.8][j];
    o.style.opacity = t >= start ? 1 : 0;
    if (!j) o.style.transform = "scale(" + (0.8 + 0.2 * ease(t, 22, 22.2)) + ")";
  });
}
