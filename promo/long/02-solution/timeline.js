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
  [14.32, 1.14, 195, 423],
  [15.25, 1.52, 195, 523],
  [22.82, 1.52, 195, 523],
  [23.43, 1.5, 195, 365],
  [26.58, 1.5, 195, 365],
  [27.51, 1.55, 195, 513],
  [29.4, 1.55, 195, 532],
  [31.45, 1.58, 195, 570],
  [33.78, 1.58, 195, 609],
  [34.64, 1.58, 195, 609],
  [35.19, 1.19, 195, 437],
  [37.55, 1.19, 195, 437],
  [38.14, 1.23, 195, 428],
  [45.54, 1.23, 195, 428],
  [47.04, 1.27, 195, 438],
  [48.19, 1.27, 195, 438],
  [49.05, 1.41, 195, 477],
  [50.25, 1.41, 195, 477],
  [51, 1.48, 195, 560],
  [53.8, 1.48, 195, 560],
  [54.41, 1.31, 195, 428],
  [55.35, 1.31, 195, 428],
  [56.12, 1.31, 195, 428],
  [61.05, 1.31, 195, 428],
  [61.56, 1.31, 195, 428],
  [62.34, 1.39, 195, 366],
  [66.77, 1.39, 195, 366],
  [67.43, 1.39, 195, 444],
  [69.54, 1.39, 195, 444],
  [71.18, 1.39, 195, 444],
  [73.6, 1.43, 195, 444],
  [77.2, 1.43, 195, 444],
  [77.83, 1.38, 195, 369],
  [80.25, 1.38, 195, 369],
  [81.1, 1.44, 195, 411],
  [82.74, 1.44, 195, 411],
  [83.44, 1.46, 195, 486],
  [85.42, 1.46, 195, 486],
  [86.17, 1.48, 195, 554],
  [90.14, 1.48, 195, 554],
  [91.1, 1.42, 195, 478],
  [95.22, 1.42, 195, 478],
  [96.1, 1, 195, 422],
  [102, 1, 195, 422],
];
const highlights = [
  [16.68, 19.54, 8, 377, 184, 307, "#009963"],
  [19.56, 22.64, 198, 377, 183, 307, "#d65138"],
  [27.33, 28.03, 6, 479, 370, 66],
  [28.11, 29.22, 5, 434, 161, 104],
  [29.24, 31.15, 6, 540, 132, 32, "#009963"],
  [31.17, 32.42, 6, 570, 353, 59],
  [32.41, 33.74, 6, 630, 355, 66],
  [34.02, 34.56, 7, 714, 252, 59],
  [35.16, 36.63, 14, 166, 361, 115],
  [36.69, 37.47, 7, 703, 375, 68],
  [38.03, 39.25, 22, 126, 348, 66],
  [39.69, 40.9, 21, 660, 347, 52, "#009963"],
  [41.54, 43.13, 13, 613, 273, 47],
  [43.66, 44.61, 14, 167, 356, 73],
  [44.63, 45.16, 7, 710, 375, 61],
  [45.48, 45.98, 26, 134, 336, 58],
  [46, 46.77, 22, 256, 121, 61],
  [46.89, 48.25, 195, 320, 176, 61],
  [48.47, 49.02, 22, 447, 348, 60],
  [49.04, 50.32, 22, 447, 174, 60],
  [50.57, 52.18, 20, 564, 351, 42, "#009963"],
  [52.2, 53.64, 20, 606, 351, 47],
  [62.3, 64.59, 9, 53, 372, 70],
  [77.83, 78.81, 39, 5, 178, 45],
  [78.81, 80.34, 21, 108, 262, 46],
  [80.53, 81.52, 20, 215, 181, 66],
  [81.53, 82.87, 22, 295, 227, 55],
  [83.26, 85.56, 13, 437, 364, 119],
  [86.11, 88.28, 16, 523, 358, 88],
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
  // Текущий экран сохраняет своё место, когда рядом появляется второй телефон.
  const pair1 = env(55.32, 61.38, 0.78, 0.64);
  const pair2 = env(69.49, 73.58, 0.67, 0.72);
  const pair3 = env(90, 92.42, 0.62, 0.69);
  const pair = pair1 + pair2 + pair3;
  const leftMain = (t >= 69.49 && t < 71.7) || t >= 91.25;
  const shift = leftMain ? -270 : 270;
  const zoom = z * (1 - pair) + 1.166 * pair;
  const bx = (195 - cx) * z * (1 - pair) + shift * pair,
    by = (422 - cy) * z * (1 - pair) - 115 * pair;
  set("device", { transform: slide(bx, by) + " scale(" + zoom + ")" });
  const companion = slide(-(leftMain ? -1 : 1) * (888 - 618 * pair), -115) + " scale(1.166)";
  move("previous", pair1, companion);
  move("peer", pair2 + pair3, companion);
  for (const id of ["copyReceipt", "copyOrder", "copyConfirmation"]) move(id, 0);
  let second = t < 71.7 ? "copyOrder" : t < 90 ? "copyReceipt" : t < 91.25 ? "copyConfirmation" : "copyOrder";
  move(second, 1);
  if (t >= 91.25) {
    // После подтверждения второй экран остаётся на карточке в кабинете.
    move("copyOrder", 0);
    move("sellerStill", 1);
  } else move("sellerStill", 0);
  const rewind = E(3.49, 5.66),
    mins = 37 - 22 * rewind;
  const minute =
    t < 6.8 ? Math.round(mins) : t < 22.8 ? 15 : t < 37.55 ? 16 : t < 53.7 ? 17 : t < 88.4 ? 18 : 19;
  const time = "10:" + String(minute).padStart(2, "0");
  qs("#device .status span").textContent = time;
  qs("#peer .status span").textContent = time;
  set("ground", { transform: "scaleY(" + (1 + 0.055 * E(0, 1)) + ")" });
  const blur = 1 - E(6.41, 6.93) + E(95.15, 95.87);
  set("scene", {
    filter: blur ? "blur(" + px(29 * blur) + ") brightness(" + (1 - 0.56 * blur) + ")" : "none",
  });
  move("join", 1 - E(0, 0.26));
  move("intro", env(0.12, 3.13, 0.32, 0.31), slide(0, 20 * (1 - E(0.1, 0.47)) - 40 * E(2.78, 3.13)));
  qs("#intro img").style.transform = "scale(" + (0.74 + 0.26 * E(0.12, 0.46)) + ")";
  move("backTitle", env(3.06, 6.76, 0.34, 0.26), slide(0, 26 * (1 - E(3.06, 3.4))));
  move("automatic", env(95.38, 98.49, 0.31, 0.25), slide(0, 19 * (1 - E(95.38, 95.7))));
  move("benefit", E(98.5, 98.79), slide(0, 19 * (1 - E(98.5, 98.79))));
  const compare = t < 65,
    after = t > 85;
  set("lossMark", { opacity: env(56.3, 60.76, 0.32, 0.3) });
  qs("#duet h1").innerHTML = compare
    ? "Одна покупка.<br><em>Два сценария</em>"
    : after
      ? "Марина приняла заказ"
      : "Бот пишет обоим<br><em>в Telegram</em>";
  const paintSide = (side, title, headline, caption, kind) => {
    qs("#duet .sideName." + side).textContent = title;
    const d = qs("#duet .outcome." + side);
    d.className = "outcome " + side + " " + kind;
    d.innerHTML =
      "<strong><i>" +
      path(kind === "fail" ? "M6 6l12 12M6 18L18 6" : kind === "info" ? bagIcon : checkPath, 35) +
      "</i>" +
      headline +
      "</strong><small>" +
      caption +
      "</small>";
  };
  if (compare) {
    paintSide("left", "Без магазина", "Заказ потерян", "Анна не дождалась ответа", "fail");
    paintSide("right", "С Korzina", "Заказ оформлен", "Без переписки", "good");
  } else {
    paintSide("left", "Покупатель", after ? "Заказ принят" : "Подтверждение", "Анна", "good");
    paintSide("right", "Продавец", after ? "Заказ в сборке" : "Новый заказ", "Марина", "info");
  }
  move("duet", smooth(clamp((pair - 0.53) / 0.47)));
  for (const side of ["left", "right"]) {
    qs("#duet .outcome." + side).style.opacity = compare
      ? side === "left"
        ? E(56.48, 56.77)
        : E(57.65, 57.96)
      : after
        ? side === "left"
          ? E(91, 91.18)
          : 1
        : side === "left"
          ? 1
          : E(70.51, 70.77);
  }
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
  set("tgFocus", { opacity: 0 });
  const focus = env(75.44, 77.14, 0.23, 0.12);
  set("target", { display: "none" });
  set("swipe", { display: "none" });
  for (const [id, at] of [
    ["receiptCard", 66.94],
    ["copyOrderCard", 70.52],
    ["orderCard", 70.52],
    ["confirmationCard", 90.99],
    ["copyConfirmationCard", 90.99],
  ]) {
    const f = E(at, at + 0.32);
    move(id, f, slide(0, 32 * (1 - f)) + " scale(" + (0.94 + 0.06 * f) + ")");
  }
  qs("#order .act span:last-child").style.boxShadow = "inset 0 0 0 3px rgba(255,168,18," + focus + ")";
  const fPush = env(64.62, 67.14, 0.34, 0.3);
  move("push", fPush, slide(0, -153 * (1 - fPush)), { display: fPush ? "flex" : "none" });
  set("ring", { display: "none" });
  if (t < 11.03) show("channel");
  else if (t < 66.84) {
    show("app");
    if (t < 11.52) {
      show("channel");
      let f = E(11.03, 11.5);
      move("app", 1, slide(0, 844 * (1 - f)), {
        zIndex: 2,
        clipPath: "inset(0 round " + px(24 * (1 - f)) + ")",
      });
    }
    if (t < 22.82) scroll("shop", "shopScroll", 14.52, 144);
    else if (t < 23.25) page("shopScroll", "bread", 22.82, 0.4);
    else if (t < 26.81) {
      const f = E(24.82, 25.54);
      show(f < 0.5 ? "bread" : "crumb");
      if (f > 0 && f < 1) {
        set("gallery", { display: "block" });
        set("slide1", { transform: slide(-12 - 366 * f, -84) });
        set("slide2", { transform: slide(-12 + 366 * (1 - f), -84) });
      }
      const finger = env(24.57, 25.66, 0.17, 0.16);
      set("swipe", {
        display: finger ? "block" : "none",
        opacity: finger,
        transform: slide(281 - 201 * E(24.72, 25.44), 0),
      });
    } else if (t < 27.39) {
      let d = 70 * (1 - E(26.81, 27.39));
      show("crumb");
      move("details", 1, slide(0, d), {
        clipPath: "inset(" + px(72 - d) + " 0 " + px(72 + d) + " 0)",
        zIndex: 1,
      });
    } else if (t < 28.08) show("details");
    else if (t < 33.91) show("whole");
    else if (t < 34.63) show("added");
    else if (t < 37.55) page("added", "cart", 34.63, 0.4);
    else if (t < 39.26) page("cart", "checkout", 37.55, 0.4);
    else if (t < 40.92) {
      show("checkout");
      const f = E(39.26, 39.63);
      move("geoSearch", f, slide(0, 118 * (1 - f)), { zIndex: 2 });
    } else if (t < 43.24) page("geoSearch", "geoMap", 40.92, 0.34);
    else if (t < 45.24) page("geoMap", "geoDetails", 43.24, 0.34);
    else if (t < 46.88) {
      show("address");
      const f = 1 - E(45.24, 45.59);
      move("geoDetails", f, slide(0, 103 * (1 - f)), { zIndex: 2 });
    } else if (t < 49.01) show("slot");
    else if (t < 53.8) show("cash");
    else if (t < 61.5) page("cash", "done", 53.8, 0.39);
    else page("done", "homeOrder", 61.5, 0.4);
  } else if (t < 71.7) {
    show("homeOrder");
    layer("app", "receipt", 66.84, 0.46, -1);
  } else if (t < 77.19) show("order");
  else if (t < 91.25) {
    show("app");
    const f = E(77.19, 77.68);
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
    if (t < 85.5) show("placed");
    else if (t < 86.1) {
      const dy = 56 * E(85.5, 86.1);
      show("placed");
      move("scroll", 1, slide(0, -dy), {
        clipPath: "inset(" + px(56 + dy) + " 0 " + px(289 - dy) + " 0)",
        zIndex: 1,
      });
    } else if (t < 88.39) show("total");
    else {
      show("total");
      move("accepted", E(88.39, 88.68), "none", { zIndex: 1 });
    }
  } else show("confirmation");
  // Только точный признак доступности, без имитации нажатия на распроданный товар.
  if (t > 16.82 && t < 22.67) {
    const yes = t < 19.55;
    const alpha = yes ? env(16.92, 19.51) : env(19.85, 22.66);
    const pulse = 0.5 + 0.5 * Math.sin((t - 16.92) * Math.PI * 2.04);
    const c = yes ? "0,161,102" : "213,72,52";
    set("target", {
      display: "block",
      opacity: alpha,
      left: px(yes ? 131 : 207),
      top: px(yes ? 500 : 562),
      width: px(yes ? 56 : 147),
      height: px(yes ? 56 : 33),
      borderRadius: px(yes ? 36 : 8),
      borderColor: "rgb(" + c + ")",
      boxShadow: "0 0 0 " + px(4 + 5 * pulse) + " rgba(" + c + ",.16)",
      background: yes ? "#00aa6608" : "#ff66441a",
    });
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
  tip("note", 0, 0);
  for (const [from, to, caption, icon, y, tone = "#ff335f"] of notes) {
    if (t < from || t >= to) continue;
    el("note").innerHTML = "<i>" + path(icon, 44) + "</i><div>" + caption + "</div>";
    qs("#note i").style.background = tone;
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
  tip("clock", env(3, 6.75, 0.29, 0.22), 641);
  qs("#clock strong").textContent = time;
  el("arrows").innerHTML = path("M21 5L12 12L21 19ZM11 5L2 12L11 19Z", 82);
  document
    .querySelectorAll(".dial span")
    .forEach((s, j) => (s.style.transform = "rotate(" + [-60 + mins * 0.5, mins * 6, mins * 76][j] + "deg)"));
  el("bagLabel").textContent = "Заказ принят";
  set("check", { strokeDasharray: "110", strokeDashoffset: 60 * (1 - E(93.12, 93.45)) });
  tip("bag", env(92.94, 95.33, 0.33, 0.24), 1513, 23);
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
