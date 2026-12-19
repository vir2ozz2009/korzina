function flight(t, events) {
  let bump = 0;
  show("copy", false);
  for (const [at, id, x, y, sourceY] of events) {
    const dt = t - at;
    show(id, dt >= 0.0999);
    show("sum" + id, dt >= 0.4999);
    if (dt >= 0.1 - 1e-6 && dt < 0.5) {
      const u = clamp((dt - 0.1) / 0.4),
        cx = x + 88.5,
        cy = y + 151.5;
      show("copy", true);
      style("copy", {
        left: x + "px",
        top: y + "px",
        backgroundPosition: -x + "px " + -sourceY + "px",
        transform:
          "translate(" +
          ((279 - cx) * u + Math.sin(Math.PI * u) * (cx > 195 ? -83 : 45)) +
          "px," +
          ((704 - cy) * u - 127 * Math.sin(Math.PI * u)) +
          "px) scale(" +
          (1 - 0.93 * u) +
          ")",
        opacity: clamp((1 - u) * 6),
      });
    }
    bump += 0.08 * (ease(dt, 0.46, 0.54) - ease(dt, 0.54, 0.63));
  }
  style("basket", { transform: "scale(" + (1 + bump) + ")" });
}
function touch(t, points) {
  ring.remove();
  for (const [at, x, y] of points) {
    const dt = t - at;
    if (dt < -0.00001 || dt >= 0.24) continue;
    const d = (120 - 40 * clamp(dt / 0.15)) / scale;
    Object.assign(ring.style, {
      left: x + "px",
      top: y + "px",
      width: d + "px",
      height: d + "px",
      opacity: 0.6 * clamp((0.24 - dt) / 0.09),
    });
    sel(".glass").append(ring);
  }
}
function editorial(sec, titleAt, endAt) {
  const n = sec - titleAt - 0.6,
    fin = sec >= endAt;
  const blur = (titleAt ? ease(n, -0.12, 0) : 1) * (1 - clamp((n - 0.95) / 0.25));
  style("scene", {
    display: fin ? "none" : "block",
    filter: blur ? "blur(" + 31 * blur + "px) brightness(" + (1 - 0.45 * blur) + ")" : "none",
  });
  const up = clamp((n - 0.9) / 0.2);
  style("title", {
    opacity: Math.min(clamp((n + 0.48) / 0.3), 1 - up),
    transform: "translateY(calc(-50% - " + up * 60 + "px))",
  });
  const mid = 50 + 3.6 * Math.sin((Math.PI * Math.min(sec, endAt)) / 6);
  const stops = titleAt && !fin ? ["#ff8fa3", "#ffaa97", "#ffc48a"] : ["#ff004d", "#ff3d33", "#ff7a1a"];
  style("ground", {
    background: "linear-gradient(" + stops[0] + "," + stops[1] + " " + mid + "%," + stops[2] + ")",
  });
  style("end", { opacity: +fin });
  [...el("end").children].forEach((o, i) => {
    o.style.opacity = +(sec + 1e-6 >= endAt + [0, 0.2, 0.5, 0.8][i]);
    if (!i) o.style.transform = "scale(" + (0.8 + 0.2 * ease(sec, endAt, endAt + 0.2)) + ")";
  });
}
const taps = [
  [5.4, 195, 791],
  [8.6, 195, 462],
  [11.5, 159, 573],
  [12.2, 348, 573],
  [13, targets.both[0], 792],
  [14.2, 195, targets.cart[1] + 88],
  [19.7, 282, 565],
  [24.7, 195, targets.seller[1] + 48],
];
function inbox(sec) {
  const t = sec - 1.8;
  const count = arrivals.filter((a) => a <= t + 0.00001).length;
  el("count").textContent = sec < 16.4 ? count : Math.round(23 - 22 * ease(sec, 16.4, 16.7));
  style("count", { opacity: +(count > 0) });
  // The first five questions stay legible. The quick replies fill nine compact rows.
  const lines = Array.from({ length: 9 }, (_, i) =>
    ease(t, arrivals[5 + 2 * i], arrivals[5 + 2 * i] + 0.105),
  );
  rows.forEach((o, j) => {
    const first = j < 5,
      pair = Math.floor((j - 5) / 2);
    const u = ease(t, arrivals[j], arrivals[j] + (first ? 0.21 : 0.105));
    const earlier = arrivals.slice(j + 1, 5).reduce((s, a) => s + ease(t, a, a + 0.21), 0);
    const exit = ease(t, 4 + (j % 4) * 0.027, 4.42 + (j % 4) * 0.026);
    const dx = (!first && j % 2 === 0 ? 188 : 0) + (j % 2 ? 1 : -1) * exit * (365 + 12 * (j % 5));
    const y =
      (first
        ? 588 - earlier * 76 - lines.reduce((a, v) => a + 30 * v, 0)
        : 629 - lines.slice(pair + 1).reduce((a, v) => a + 30 * v, 0)) +
      (1 - u) * (first ? 92 : 37) +
      exit * (j - 11) * 14;
    Object.assign(o.style, {
      opacity: u * (1 - exit),
      transform: "translate(" + dx + "px," + y + "px)",
    });
  });
  const a = ease(t, 3.7, 4);
  style("card", {
    opacity: sec < 15.9 ? a : 0,
    transform: "translateY(" + 365 * (1 - a) + "px) scale(" + (0.8 + 0.2 * a) + ")",
  });
  sel(".open").style.filter = sec >= 8.7 ? "brightness(.88)" : "none";
  sel(".composer div").style.background = t >= 3.7 && t < 4 ? "#e0efff" : "white";
  style("bill", {
    opacity: sec >= 15.9 ? 1 : 0,
    filter: sec >= 19.8 ? "brightness(.94)" : "none",
  });
}
// Animate the boundary inside the fixed phone. The Telegram conversation stays behind it.
function expand(t) {
  const k = 1 - ease(t, 8.8, 9.4) + ease(t, 15.9, 16.5) - ease(t, 19.8, 20.4);
  const inset = t < 15.9 ? [339, 26, 339, 26] : [241, 20, 249, 20];
  style("expand", {
    clipPath: "inset(" + inset.map((x) => x * k + "px").join(" ") + " round " + 25 * k + "px)",
    opacity: clamp((1 - k) * 2.1),
  });
  show("cart", t >= 13.1 && t < 16.5);
  style("cart", {
    transform: "translateX(" + (1 - ease(t, 13.1, 13.45)) * 100 + "%)",
    filter: t >= 14.3 ? "brightness(.93)" : "none",
  });
  show("done", t >= 14.4 && t < 16.5);
  style("done", { transform: "translateX(" + (1 - ease(t, 14.4, 14.75)) * 100 + "%)" });
  show("seller", t >= 19.8);
  show("accepted", t >= 24.8);
  flight(t, [
    [11.5, "first", 12, 339, 57],
    [12.2, "both", 201, 339, 57],
  ]);
}
const captions = [
  [6.1, 8.45, 1230, "Отправьте ссылку<br>на свой магазин"],
  [9.55, 12.9, 525, "Покупатель сам<br>выбирает товары", true],
  [16.55, 19.55, 1390, "Бот сообщит о заказе<br>в Telegram"],
  [20.55, 23.55, 1575, "В кабинете — состав заказа,<br>адрес и время доставки"],
  [23.6, 24.86, 1295, "Нажмите «Принять»", true],
  [24.9, 26.35, 734, "Заказ в работе"],
];
function explain(t) {
  const item = captions.find(([a, b]) => t >= a && t < b);
  if (!item) {
    style("pa", { opacity: 0 });
    return;
  }
  const [a, b, y, html, down] = item;
  if (el("caption").innerHTML !== html) el("caption").innerHTML = html;
  el("pa").classList.toggle("down", !!down);
  const p = clamp((t - a) / 0.25);
  style("pa", {
    opacity: Math.min(p, clamp((b - t) / 0.2)),
    top: y + "px",
    transform: "translateX(-50%) scale(" + (0.92 + 0.08 * p) + ")",
  });
}
function frame(i) {
  const t = i / 30;
  editorial(t, 0, 30);
  inbox(t);
  expand(t);
  const bread = ease(t, 9.65, 10.15) - ease(t, 10.85, 11.35);
  const order = ease(t, 20.5, 21) - ease(t, 23.05, 23.55);
  const depart = ease(t, 26.4, 26.95);
  style("mobile", {
    transform:
      "translate(" +
      190 * bread +
      "px," +
      (-396 * bread - 150 * order + 1800 * depart) +
      "px) scale(" +
      scale * (1 + 0.6 * bread + 0.24 * order) +
      ")",
  });
  explain(t);
  touch(t, taps);
  const appear = ease(t, 26.8, 27.17);
  style("result", {
    opacity: appear * (1 - ease(t, 29.7, 30)),
    transform: "translateY(" + (1 - appear) * 48 + "px)",
  });
  const answer = ease(t, 27.42, 27.82);
  style("answer", { opacity: answer, transform: "translateY(" + (1 - answer) * 42 + "px)" });
}
