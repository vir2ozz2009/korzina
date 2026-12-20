// 30 кадров/с. Рендер одного кадра не зависит от предыдущего.
const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => x * x * (3 - 2 * x);
const set = (id, o) => Object.assign(el(id).style, o);
const px = (x) => x + "px";
const slide = (x, y) => "translate(" + px(x) + "," + px(y) + ")";
const keyframes = [
  // конец движения камеры, относительный масштаб, центр в координатах стекла
  [0, 1, 195, 422],
  [3.1, 1, 195, 422],
  [3.75, 1.1, 195, 410],
  [5.55, 1.16, 195, 426],
  [6.18, 1.18, 195, 404],
  [6.75, 1.22, 195, 407],
  [7.76, 1.22, 195, 407],
  [8.6, 1.49, 188, 508],
  [9.9, 1.49, 188, 508],
  [10.32, 1.18, 195, 467],
  [11.12, 1.18, 195, 467],
  [11.35, 1.38, 195, 535],
  [11.83, 1.38, 195, 535],
  [12.32, 1.2, 195, 426],
  [13, 1.2, 195, 426],
  [13.74, 1.37, 178, 485],
  [14.15, 1.37, 178, 435],
  [14.66, 1.56, 195, 385],
  [16.86, 1.56, 195, 385],
  [17.64, 1.72, 178, 602],
  [19.46, 1.72, 178, 602],
  [20.14, 1.62, 190, 615],
  [22.46, 1.62, 190, 615],
  [23.12, 1.63, 190, 616],
  [24.9, 1.63, 190, 616],
  [25.47, 1.53, 194, 638],
  [27.88, 1.53, 194, 638],
  [28.24, 1.18, 195, 442],
  [29.35, 1.18, 195, 442],
  [29.71, 1.4, 195, 553],
  [30.11, 1.4, 195, 553],
  [30.46, 1.53, 195, 561],
  [31.47, 1.53, 195, 561],
  [32.12, 1.56, 195, 385],
  [34.46, 1.56, 195, 385],
  [35.14, 1.55, 195, 543],
  [35.55, 1.55, 195, 543],
  [36.13, 1.55, 195, 585],
  [38.42, 1.55, 195, 585],
  [38.94, 1.43, 195, 394],
  [39.92, 1.43, 195, 394],
  [40.45, 1.45, 191, 506],
  [41.82, 1.45, 191, 506],
  [42.43, 1.14, 195, 419],
  [43.05, 1.14, 195, 419],
  [43.67, 1.45, 195, 325],
  [44.74, 1.45, 195, 325],
  [45.14, 1.57, 190, 438],
  [46.1, 1.57, 190, 438],
  [46.68, 1.42, 195, 340],
  [47.52, 1.42, 195, 340],
  [48.18, 1.52, 195, 474],
  [49.07, 1.52, 195, 474],
  [49.7, 1.5, 195, 567],
  [50.69, 1.5, 195, 567],
  [51.22, 1.5, 195, 344],
  [52.32, 1.5, 195, 344],
  [53.0, 1.43, 193, 506],
  [54.7, 1.43, 193, 506],
  [55.19, 1.49, 190, 491],
  [56.89, 1.49, 190, 491],
  [57.13, 1, 195, 422],
  [60, 1, 195, 422],
];
// Сначала вопрос. Затем камера и акцент на ответе. Цвет не перекрывает буквы.
const highlights = [
  [17.59, 19.33, 6, 607, 100, 37],
  [20.18, 22.31, 6, 629, 354, 67],
  [22.96, 24.03, 6, 571, 347, 61],
  [24.18, 25.37, 5, 434, 161, 104],
  [26.15, 27.44, 7, 715, 252, 58],
  [30.44, 31.42, 21, 565, 348, 39],
  [32.05, 32.7, 22, 256, 120, 61],
  [32.96, 34.36, 195, 320, 176, 61],
  [35.44, 36.04, 22, 447, 174, 60],
  [36.18, 38.18, 15, 531, 360, 123],
  [46.58, 47.05, 52, 7, 166, 43],
  [47.05, 47.72, 22, 218, 123, 65],
  [47.8, 48.48, 19, 474, 254, 81],
  [48.48, 49.09, 22, 298, 190, 51],
  [49.45, 50.29, 20, 527, 352, 53],
  [51.18, 52.37, 21, 76, 205, 49],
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
  qs(".status span").textContent =
    t < 11.95 ? "10:15" : t < 22 ? "10:16" : t < 34 ? "10:17" : t < 42 ? "10:18" : "10:36";
  set("ground", {
    transform:
      "scaleY(" +
      (1 + 0.055 * E(0, 1)) +
      ") translateY(" +
      2.6 * Math.sin((t * Math.PI) / 6) * E(0, 1) * (1 - E(56.79, 57.13)) +
      "%)",
  });
  const blur = 1 - E(2.64, 3.16) + E(56.81, 57.13);
  set("scene", {
    filter: blur ? "blur(" + px(30 * blur) + ") brightness(" + (1 - 0.48 * blur) + ")" : "none",
  });
  move("join", 1 - E(0, 0.35));
  move("intro", env(0.09, 3.01, 0.37, 0.33), slide(0, 21 * (1 - E(0.08, 0.47)) - 52 * E(2.66, 3.01)));
  qs("#intro img").style.transform = "scale(" + (0.77 + 0.23 * E(0.1, 0.45)) + ")";
  move("outro", E(56.92, 57.13), slide(0, 20 * (1 - E(56.92, 57.13))));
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
  set("tgFocus", {
    left: "8px",
    top: "124px",
    width: "334px",
    height: "58px",
    opacity: env(45.29, 46.18, 0.14, 0.15),
  });
  const v = E(10.92, 11.1);
  move("greeting", 1 - v);
  move("welcome", v, slide(0, (1 - v) * 20));
  for (const [id, at] of [
    ["receiptCard", 40.08],
    ["orderCard", 44.65],
    ["confirmationCard", 52.66],
  ]) {
    let f = E(at, at + 0.29);
    move(id, f, slide(0, (1 - f) * 45) + " scale(" + (0.94 + 0.06 * f) + ")");
  }
  if (t < 6.22) {
    show("app");
    show("shop");
    if (t >= 5.87) layer("app", "channel", 5.87, 0.35, -1);
  } else if (t < 9.9) show("channel");
  else if (t < 11.82) layer("channel", "bot", 9.9);
  else if (t < 40.02) {
    show("app");
    if (t < 12.23) {
      show("bot");
      move("app", 1, slide(0, 844 * (1 - E(11.82, 12.22))), { zIndex: 2 });
    }
    if (t < 13.9) scroll("shop", "shopScroll", 12.87, 144);
    else if (t < 14.3) page("shopScroll", "bread", 13.9);
    else if (t < 15.47) show("bread");
    else if (t < 15.89) {
      const f = E(15.47, 15.89);
      show(f < 0.5 ? "bread" : "crumb");
      set("gallery", { display: "block" });
      set("slide1", { transform: slide(-12 - 366 * f, -84) });
      set("slide2", { transform: slide(-12 + 366 * (1 - f), -84) });
    } else if (t < 19.65) show("crumb");
    else if (t < 20.15) {
      // Неподвижные шапка и нижняя панель, двигается только содержимое карточки.
      let d = 70 * (1 - E(19.65, 20.15));
      show("crumb");
      move("details", 1, slide(0, d), {
        clipPath: "inset(" + px(72 - d) + " 0 " + px(72 + d) + " 0)",
        zIndex: 1,
      });
    } else if (t < 24.04) show("details");
    else if (t < 25.69) show("whole");
    else if (t < 27.86) show("added");
    else if (t < 28.74) page("added", "cart", 27.86);
    else if (t < 29.36) page("cart", "checkout", 28.74);
    else if (t < 30.35) {
      let f = E(29.36, 29.68) * (1 - E(30.09, 30.35));
      show(t < 30.09 ? "checkout" : "address");
      move("addresses", f, slide(0, 144 * (1 - f)), { zIndex: 2 });
    } else if (t < 32.88) show("address");
    else if (t < 35.35) show("slot");
    else if (t < 38.4) show("cash");
    else page("cash", "done", 38.4, 0.32);
  } else if (t < 42.1) {
    show("done");
    layer("app", "receipt", 40.02, 0.38, -1);
  } else if (t < 44.74) {
    layer("receipt", "inbox", 42.1, 0.36, -1);
  } else if (t < 46.19) layer("inbox", "order", 44.74);
  else if (t < 52.55) {
    show("app");
    const f = E(46.19, 46.65);
    if (f < 1) {
      show("order");
      move("app", f, slide(0, (1 - f) * 20), {
        zIndex: 2,
        clipPath:
          "inset(" +
          (1 - f) * 298 +
          "px " +
          (1 - f) * 29 +
          "px " +
          (1 - f) * 278 +
          "px " +
          (1 - f) * 11 +
          "px round " +
          (1 - f) * 21 +
          "px)",
      });
    }
    if (t < 49.08) show("placed");
    else if (t < 49.5) {
      const dy = 56 * E(49.08, 49.5);
      show("placed");
      move("scroll", 1, slide(0, -dy), {
        clipPath: "inset(" + px(56 + dy) + " 0 " + px(289 - dy) + " 0)",
        zIndex: 1,
      });
    } else if (t < 50.61) show("total");
    else {
      show("total");
      move("accepted", E(50.61, 50.77), "none", { zIndex: 1 });
    }
  } else {
    show("accepted");
    layer("app", "confirmation", 52.55, 0.44, -1);
  }
  for (const [from, to, x, y, w, h] of highlights) {
    if (t < from || t > to) continue;
    let f = env(from, to, 0.13, 0.13);
    set("emphasis", {
      display: "block",
      left: px(x),
      top: px(y),
      width: px(w),
      height: px(h),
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
  for (const [from, to, caption, y] of questions) {
    if (t >= from && t < to) {
      el("question").innerHTML = anna + "<div><b>Анна</b>" + caption + "</div>";
      tip("question", env(from, to), y);
    }
  }
  tip("note", 0, 0);
  for (const [j, [from, to, caption, icon]] of notes.entries()) {
    if (t >= from && t < to) {
      el("note").innerHTML = "<i>" + path(icon, 44) + "</i><div>" + caption + "</div>";
      let pin = j === 0 ? 661 : j === 1 ? appY(214) : appY(711);
      let y = 1050 + (pin - cy) * z + (j === 0 ? 30 : j === 1 ? 30 : -198);
      el("note").className = j !== 2 ? "under" : "";
      tip("note", env(from, to, 0.25, 0.2), y);
    }
  }
  tip("clock", env(41.98, 43.87), 855);
  document
    .querySelectorAll(".dial span")
    .forEach((s, j) => (s.style.transform = "rotate(" + [-42, 216, 180 + (t - 42) * 66][j] + "deg)"));
  const bag = env(54.97, 56.99, 0.24, 0.21);
  tip("bag", bag, 1556, 34);
  set("check", { strokeDasharray: "64", strokeDashoffset: 64 * (1 - E(55.14, 55.4)) });
  set("ring", { display: "none" });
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
