// 30 кадров/с. Рендер одного кадра не зависит от предыдущего.
const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => x * x * (3 - 2 * x);
const set = (id, o) => Object.assign(el(id).style, o);
const px = (x) => x + "px";
const slide = (x, y) => "translate(" + px(x) + "," + px(y) + ")";
const keyframes = [
  [0, 1, 195, 422],
  [6.42, 1, 195, 422],
  [7.12, 1.18, 195, 415],
  [8.47, 1.18, 195, 415],
  [9.28, 1.42, 190, 524],
  [11.03, 1.42, 190, 524],
  [11.63, 1.08, 195, 425],
  [13.94, 1.15, 195, 423],
  [19.31, 1.15, 195, 423],
  [20.31, 1.5, 195, 522],
  [24.72, 1.5, 195, 522],
  [25.31, 1.52, 195, 393],
  [27.99, 1.52, 195, 393],
  [28.86, 1.59, 190, 593],
  [35.45, 1.59, 190, 593],
  [36.09, 1.51, 195, 627],
  [36.94, 1.51, 195, 627],
  [37.47, 1.18, 195, 437],
  [40.56, 1.18, 195, 437],
  [41.13, 1.43, 195, 564],
  [41.93, 1.43, 195, 564],
  [42.43, 1.26, 195, 424],
  [42.74, 1.26, 195, 424],
  [43.27, 1.56, 195, 565],
  [44.95, 1.56, 195, 565],
  [45.54, 1.52, 195, 390],
  [48.41, 1.52, 195, 390],
  [49.11, 1.52, 195, 548],
  [49.73, 1.52, 195, 548],
  [50.24, 1.55, 195, 585],
  [52.79, 1.55, 195, 585],
  [53.32, 1.39, 195, 394],
  [57.43, 1.39, 195, 394],
  [58.02, 1.43, 195, 410],
  [60.23, 1.43, 195, 410],
  [60.73, 1, 195, 422],
  [66.77, 1, 195, 422],
  [67.53, 1.39, 195, 453],
  [70.46, 1.39, 195, 453],
  [71.15, 1.13, 195, 423],
  [71.83, 1.51, 195, 331],
  [73.55, 1.51, 195, 331],
  [74.27, 1.13, 195, 423],
  [75.45, 1.43, 195, 430],
  [76.98, 1.43, 195, 430],
  [77.46, 1.16, 195, 422],
  [79.68, 1.16, 195, 422],
  [80.28, 1.48, 190, 445],
  [83.19, 1.48, 190, 445],
  [83.82, 1.39, 195, 437],
  [85.45, 1.39, 195, 437],
  [85.94, 1.43, 195, 365],
  [87.24, 1.43, 195, 365],
  [87.87, 1.49, 195, 566],
  [89.48, 1.49, 195, 566],
  [90, 1.46, 195, 358],
  [91.21, 1.46, 195, 358],
  [91.86, 1.42, 195, 478],
  [95, 1.42, 195, 478],
];
const highlights = [
  [20.3, 22.19, 9, 377, 183, 311, "#00ab74"],
  [22.64, 24.53, 198, 377, 183, 311, "#d85e3b"],
  [28.91, 30.9, 6, 629, 354, 67],
  [31.59, 33.78, 6, 570, 346, 61],
  [34.69, 35.52, 5, 434, 161, 104],
  [35.52, 36.29, 5, 539, 135, 32, "#00ab74"],
  [36.46, 36.96, 7, 715, 252, 58],
  [37.45, 39.33, 15, 167, 360, 113],
  [40.02, 40.55, 23, 116, 345, 76],
  [41.03, 41.95, 15, 642, 355, 62],
  [42.29, 42.96, 24, 136, 342, 57],
  [43.1, 44.87, 21, 565, 348, 39],
  [45.44, 46.18, 22, 256, 120, 61],
  [46.46, 48.33, 195, 320, 176, 61],
  [49.4, 50.01, 22, 447, 174, 60],
  [50.12, 52.52, 15, 531, 360, 123],
  [71.42, 73.9, 9, 53, 372, 70],
  [83.78, 84.68, 22, 218, 123, 65],
  [84.64, 85.49, 19, 474, 254, 81],
  [85.7, 86.55, 22, 298, 200, 51],
  [86.53, 87.35, 22, 110, 244, 45],
  [87.85, 89.31, 18, 523, 354, 90],
  [89.97, 91.3, 21, 76, 205, 49],
];
function frame(i) {
  const t = i / 30,
    E = (a, b) => smooth(clamp((t - a) / (b - a)));
  const env = (a, b, enter = 0.23, leave = 0.18) => E(a, a + enter) * (1 - E(b - leave, b));
  const move = (id, opacity, transform = "none", extra = {}) =>
    set(id, { display: opacity > 0 ? "block" : "none", opacity, transform, ...extra });
  const next = keyframes.findIndex((k) => k[0] > t),
    a = keyframes[next - 1],
    b = keyframes[next],
    u = E(a[0], b[0]);
  const interp = (k) => a[k] + (b[k] - a[k]) * u;
  const z = interp(1) * scale,
    cx = interp(2),
    cy = interp(3);
  set("device", { transform: slide((195 - cx) * z, (422 - cy) * z) + " scale(" + z + ")" });
  const rewind = E(3.49, 5.66),
    forward = E(77.36, 78.98);
  const minute =
    t < 6.8
      ? Math.round(37 - 22 * rewind)
      : t < 20
        ? 15
        : t < 39
          ? 16
          : t < 51
            ? 17
            : t < 77
              ? 18
              : Math.round(18 + 18 * forward);
  const time = "10:" + String(minute).padStart(2, "0");
  qs(".status span").textContent = time;
  qs(".lockTime").textContent = time;
  set("ground", {
    transform:
      "scaleY(" +
      (1 + 0.055 * E(0, 1)) +
      ") translateY(" +
      2.6 * Math.sin((t * Math.PI) / 6) * E(0, 1) * (1 - E(93, 94)) +
      "%)",
  });
  const blur =
    1 -
    E(6.41, 6.93) +
    env(16.83, 19.97, 0.35, 0.48) +
    env(60.2, 67.22, 0.47, 0.42) +
    env(76.93, 79.65, 0.35, 0.47);
  set("scene", {
    filter: blur ? "blur(" + px(29 * blur) + ") brightness(" + (1 - 0.56 * blur) + ")" : "none",
  });
  move("join", 1 - E(0, 0.26));
  move("intro", env(0.12, 3.13, 0.32, 0.31), slide(0, 20 * (1 - E(0.1, 0.47)) - 40 * E(2.78, 3.13)));
  qs("#intro img").style.transform = "scale(" + (0.74 + 0.26 * E(0.12, 0.46)) + ")";
  move("backTitle", env(3.06, 6.76, 0.34, 0.26), slide(0, 26 * (1 - E(3.06, 3.4))));
  move("memory", env(13.94, 17.16, 0.29, 0.3));
  move("recall", env(14.08, 17.01, 0.25, 0.22), slide(0, 23 * (1 - E(14.08, 14.33))));
  move("answers", env(17.03, 19.71, 0.28, 0.25));
  move("lost", env(54.9, 57.81, 0.26, 0.26));
  move("automatic", env(60.41, 63.47, 0.3, 0.25));
  move("benefit", env(63.48, 67.0, 0.26, 0.26));
  move("busy", env(77, 79.54, 0.24, 0.26));
  for (const k of layers) move(k, 0, "none", { clipPath: "none", zIndex: 0 });
  for (const k of plates) move(k, 0, "none", { clipPath: "none", zIndex: 0 });
  const show = (k) => move(k, 1);
  const page = (from, to, at, d = 0.35, up = false) => {
    let v = E(at, at + d);
    if (v < 1) move(from, 1, slide(up ? 0 : -64 * v, 0), { zIndex: 1 });
    move(to, 1, slide(up ? 0 : 390 * (1 - v), up ? 780 * (1 - v) : 0), { zIndex: 2 });
  };
  const appY = (y) => 80 + 0.96 * y;
  const layer = (from, to, at, d = 0.35, dir = 1) => {
    let v = E(at, at + d);
    if (v < 1) move(from, 1, slide(-68 * v * dir, 0), { zIndex: 1 });
    move(to, 1, slide(390 * (1 - v) * dir, 0), { zIndex: 2 });
  };
  const scroll = (p, q, start, delta, top = 0, base = 718) => {
    let f = E(start, start + 0.5);
    show(p);
    move(q, 1, slide(0, delta * (1 - f)), {
      clipPath:
        "inset(" + px(Math.max(0, top - delta * (1 - f))) + " 0 " + px(780 - base + delta * (1 - f)) + " 0)",
      zIndex: 1,
    });
    if (top > 0) set(p, { clipPath: "inset(0 0 " + px(780 - top) + " 0)" });
  };
  set("gallery", { display: "none" });
  set("emphasis", { display: "none" });
  set("tgFocus", { left: "8px", top: "124px", width: "334px", height: "58px", opacity: env(81.33, 82.98) });
  for (const [id, at] of [
    ["receiptCard", 67.28],
    ["orderCard", 79.91],
    ["confirmationCard", 91.57],
    ["push", 74.64],
  ]) {
    let f = E(at, at + 0.33);
    move(id, f, slide(0, (id === "push" ? -75 : 44) * (1 - f)) + " scale(" + (0.93 + 0.07 * f) + ")", {
      display: id === "push" ? "flex" : "block",
    });
  }
  set("earlier", { opacity: E(91.27, 91.72) });
  set("ring", { display: "none" });
  if (t < 11.03) show("channel");
  else if (t < 67.01) {
    show("app");
    if (t < 11.52) {
      show("channel");
      let f = E(11.03, 11.5);
      move("app", 1, slide(0, 844 * (1 - f)), {
        zIndex: 2,
        clipPath: "inset(0 round " + px(24 * (1 - f)) + ")",
      });
    }
    if (t < 24.75) scroll("shop", "shopScroll", 19.54, 144);
    else if (t < 25.18) page("shopScroll", "bread", 24.75, 0.4);
    else if (t < 26.26) show("bread");
    else if (t < 26.74) {
      let f = E(26.26, 26.74);
      show(f < 0.5 ? "bread" : "crumb");
      set("gallery", { display: "block" });
      set("slide1", { transform: slide(-12 - 366 * f, -84) });
      set("slide2", { transform: slide(-12 + 366 * (1 - f), -84) });
    } else if (t < 28.33) show("crumb");
    else if (t < 28.9) {
      let d = 70 * (1 - E(28.33, 28.9));
      show("crumb");
      move("details", 1, slide(0, d), {
        clipPath: "inset(" + px(72 - d) + " 0 " + px(72 + d) + " 0)",
        zIndex: 1,
      });
    } else if (t < 34.58) show("details");
    else if (t < 36.26) show("whole");
    else if (t < 36.98) show("added");
    else if (t < 39.59) page("added", "cart", 36.98, 0.42);
    else if (t < 40.54) page("cart", "checkout", 39.59, 0.42);
    else if (t < 42.34) {
      const f = E(40.54, 40.95) * (1 - E(41.96, 42.34));
      show(t < 41.96 ? "checkout" : "address");
      move("addresses", f, slide(0, 130 * (1 - f)), { zIndex: 2 });
    } else if (t < 46.36) show("address");
    else if (t < 49.39) show("slot");
    else if (t < 52.82) show("cash");
    else page("cash", "done", 52.82, 0.37);
  } else if (t < 70.51) {
    show("done");
    layer("app", "receipt", 67.01, 0.4, -1);
  } else if (t < 73.86) {
    show("homeOrder");
    layer("receipt", "app", 70.51, 0.42);
  } else if (t < 79.78) {
    show("homeOrder");
    layer("app", "lock", 73.86, 0.46, -1);
  } else if (t < 83.22) layer("lock", "order", 79.78, 0.43);
  else if (t < 91.24) {
    show("app");
    const f = E(83.22, 83.66);
    if (f < 1) {
      show("order");
      move("app", f, slide(0, (1 - f) * 20), {
        zIndex: 2,
        clipPath:
          "inset(" +
          px((1 - f) * 308) +
          " " +
          px((1 - f) * 29) +
          " " +
          px((1 - f) * 265) +
          " " +
          px((1 - f) * 11) +
          " round " +
          px((1 - f) * 21) +
          ")",
      });
    }
    if (t < 87.36) show("placed");
    else if (t < 87.82) {
      const dy = 56 * E(87.36, 87.82);
      show("placed");
      move("scroll", 1, slide(0, -dy), {
        clipPath: "inset(" + px(56 + dy) + " 0 " + px(289 - dy) + " 0)",
        zIndex: 1,
      });
    } else if (t < 89.47) show("total");
    else {
      show("total");
      move("accepted", E(89.47, 89.65), "none", { zIndex: 1 });
    }
  } else {
    show("accepted");
    layer("app", "confirmation", 91.24, 0.48, -1);
  }
  for (const [from, to, x, y, w, h, color = "#ffa812"] of highlights) {
    if (t < from || t > to) continue;
    let f = env(from, to, 0.13, 0.13);
    set("emphasis", {
      display: "block",
      left: px(x),
      top: px(y),
      width: px(w),
      height: px(h),
      borderColor: color,
      background: color + "12",
      opacity: f,
      zIndex: 4,
      transform: "scale(" + (1 + 0.05 * (1 - f)) + ")",
    });
  }
  const tip = (id, alpha, top, dy = 20) => {
    set(id, {
      display: alpha > 0 ? "flex" : "none",
      opacity: alpha,
      top: px(top),
      transform: "translate(-50%," + px(dy * (1 - alpha)) + ") scale(" + (0.92 + 0.08 * alpha) + ")",
    });
  };
  tip("question", 0, 0);
  for (const [from, to, caption, answer, at, y] of questions) {
    if (t < from || t >= to) continue;
    qs(".ask strong").textContent = caption;
    qs(".answer div").innerHTML = answer;
    qs(".answer i").innerHTML = path(checkPath, 46);
    const f = E(at, at + 0.23);
    Object.assign(qs(".answer").style, {
      opacity: f,
      height: px(121 * f),
      paddingTop: px(22 * f),
      paddingBottom: px(22 * f),
      overflow: "hidden",
    });
    tip("question", env(from, to, 0.2, 0.17), y + (from === 39.65 ? 150 * E(42.74, 43.27) : 0));
  }
  tip("note", 0, 0);
  for (const [from, to, caption, icon, y] of notes) {
    if (t < from || t >= to) continue;
    el("note").innerHTML = "<i>" + path(icon, 44) + "</i><div>" + caption + "</div>";
    const pos =
      y === "link" ? 1050 + (670 - cy) * z + 25 : y === "home" ? 1050 + (appY(121) - cy) * z + 48 : y;
    el("note").className = typeof y === "number" ? "flat" : "under";
    tip("note", env(from, to, 0.25, 0.2), pos);
  }
  tip("recipient", 0, 0);
  for (const [from, to, who, caption, seller, y] of roles) {
    if (t < from || t >= to) continue;
    el("recipient").innerHTML =
      "<i>" + (seller ? mark : anna) + tg + "</i><div><small>" + who + "</small>" + caption + "</div>";
    tip("recipient", env(from, to), y);
  }
  const rev = t < 30,
    mins = rev ? 37 - 22 * rewind : 18 + 18 * forward;
  tip("clock", rev ? env(3, 6.75, 0.29, 0.22) : env(77.02, 79.56, 0.22, 0.25), rev ? 641 : 763);
  qs("#clock strong").textContent = time;
  el("arrows").innerHTML = path("M21 5L12 12L21 19ZM11 5L2 12L11 19Z", 82);
  set("arrows", { transform: rev ? "none" : "rotate(180deg)" });
  document
    .querySelectorAll(".dial span")
    .forEach((s, j) => (s.style.transform = "rotate(" + [-60 + mins * 0.5, mins * 6, mins * 76][j] + "deg)"));
  const negative = t < 57.68,
    final = t > 90,
    bag = final ? E(93.02, 93.34) : negative ? env(55.05, 57.68, 0.22, 0.19) : env(57.71, 60.48, 0.26, 0.2);
  el("bag").className = negative ? "negative" : "";
  el("bagLabel").innerHTML = final
    ? "Заказ принят"
    : negative
      ? "<small>Без магазина</small>Заказ потерян"
      : "<small>С Korzina</small>Заказ получен";
  el("check").setAttribute("d", negative ? "M119 106l32 32M151 106l-32 32" : "M117 122l12 12 24-27");
  set("check", {
    strokeDasharray: "110",
    strokeDashoffset: negative ? 0 : 60 * (1 - (final ? E(93.14, 93.42) : E(57.86, 58.17))),
  });
  tip("bag", bag, final ? 1513 : 1556, 23);
  for (let [at, x, y, type] of taps) {
    const dt = t - at;
    if (dt < -0.00001 || dt > 0.24) continue;
    const size = px((120 - 40 * clamp(dt / 0.15)) / z);
    set("ring", {
      display: "block",
      width: size,
      height: size,
      left: px(x),
      top: px(type === "tg" ? y : appY(y)),
      opacity: 0.72 * (1 - E(at + 0.12, at + 0.24)),
    });
  }
}
frame(0);
