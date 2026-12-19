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
  [10.1, 195, 462],
  [13, 159, 573],
  [13.7, 348, 573],
  [14.5, targets.both[0], 792],
  [15.7, 195, targets.cart[1] + 88],
  [21.2, 276.25, 581.5],
  [28.7, 195, targets.seller[1] + 48],
];
function inbox(sec) {
  const t = sec - 1.8;
  const count = arrivals.filter((a) => a <= t + 0.00001).length;
  el("count").textContent = sec < 17.9 ? count : Math.round(23 - 22 * ease(sec, 17.9, 18.2));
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
    opacity: sec < 17.4 ? a : 0,
    transform: "translateY(" + 365 * (1 - a) + "px) scale(" + (0.8 + 0.2 * a) + ")",
  });
  sel(".open").style.filter = sec >= 10.2 ? "brightness(.88)" : "none";
  sel(".composer div").style.background = t >= 3.7 && t < 4 ? "#e0efff" : "white";
  style("bill", {
    opacity: sec >= 17.4 ? 1 : 0,
    filter: sec >= 21.3 ? "brightness(.94)" : "none",
  });
}
// Animate the boundary inside the fixed phone. The Telegram conversation stays behind it.
function expand(t) {
  const k = 1 - ease(t, 10.3, 10.9) + ease(t, 17.4, 18) - ease(t, 21.3, 21.9);
  const inset = t < 17.4 ? [339, 26, 339, 26] : [241, 20, 249, 20];
  style("expand", {
    clipPath: "inset(" + inset.map((x) => x * k + "px").join(" ") + " round " + 25 * k + "px)",
    opacity: clamp((1 - k) * 2.1),
  });
  show("cart", t >= 14.6 && t < 18);
  style("cart", {
    transform: "translateX(" + (1 - ease(t, 14.6, 14.95)) * 100 + "%)",
    filter: t >= 15.8 ? "brightness(.93)" : "none",
  });
  show("done", t >= 15.9 && t < 18);
  style("done", { transform: "translateX(" + (1 - ease(t, 15.9, 16.25)) * 100 + "%)" });
  show("seller", t >= 21.3);
  show("accepted", t >= 28.8);
  flight(t, [
    [13, "first", 12, 339, 57],
    [13.7, "both", 201, 339, 57],
  ]);
}
const captions = [
  [6.1, 9.95, 1230, "Теперь ваш магазин —<br>в приложении Telegram<br>и на сайте с вашим именем"],
  [11.05, 14.4, 525, "Покупатель сам<br>выбирает товары", true],
  [18.05, 21.05, 1390, "Бот в Telegram сообщит<br>продавцу о новом заказе"],
  [22.05, 24.45, 1575, "В кабинете продавца —<br>состав заказа и адрес"],
  [24.55, 27.08, 455, "В заказе видны время<br>и способ получения —<br>доставка или самовывоз"],
  [27.6, 28.86, 1295, "Нажмите «Принять»", true],
  [28.9, 30.35, 734, "Заказ в работе"],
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
  editorial(t, 0, 34);
  inbox(t);
  expand(t);
  const bread = ease(t, 11.15, 11.65) - ease(t, 12.35, 12.85);
  const order = ease(t, 22, 22.5) - ease(t, 27.05, 27.55);
  const depart = ease(t, 30.4, 30.95);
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
  style("when", { opacity: ease(t, 24.55, 24.8) - ease(t, 26.75, 27.05) });
  explain(t);
  touch(t, taps);
  const appear = ease(t, 30.8, 31.17);
  style("result", {
    opacity: appear * (1 - ease(t, 33.7, 34)),
    transform: "translateY(" + (1 - appear) * 48 + "px)",
  });
  const answer = ease(t, 31.42, 31.82);
  style("answer", { opacity: answer, transform: "translateY(" + (1 - answer) * 42 + "px)" });
}
