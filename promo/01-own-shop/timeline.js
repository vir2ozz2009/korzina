const taps = [
  [3.6, 195, 791],
  [5.6, 195, 462],
  [8.4, 159, 573],
  [9, 348, 573],
  [9.8, targets.both[0], 792],
  [10.2, 195, targets.cart[1] + 88],
  [12.4, 195, 422],
];
function inbox(t) {
  const count = arrivals.filter((a) => a <= t + 0.00001).length;
  el("count").textContent = t < 11.5 ? count : Math.round(23 - 22 * ease(t, 11.5, 11.8));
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
    opacity: t < 11 ? a : 0,
    transform: "translateY(" + 365 * (1 - a) + "px) scale(" + (0.8 + 0.2 * a) + ")",
  });
  sel(".open").style.filter = t >= 5.7 ? "brightness(.88)" : "none";
  sel(".composer div").style.background = t >= 3.7 && t < 4 ? "#e0efff" : "white";
  style("bill", {
    opacity: t >= 11 ? 1 : 0,
    filter: t >= 12.5 ? "brightness(.94)" : "none",
  });
}
// Animate the boundary inside the fixed phone. The Telegram conversation stays behind it.
function expand(t) {
  const p = ease(t, 5.8, 6.4) - ease(t, 11, 11.5) + ease(t, 12.5, 13.1);
  const k = 1 - p;
  style("expand", {
    clipPath: "inset(" + 339 * k + "px " + 26 * k + "px round " + 25 * k + "px)",
    opacity: clamp(p * 2.1),
  });
  show("cart", t >= 9.9 && t < 11.5);
  style("cart", {
    transform: "translateX(" + (1 - ease(t, 9.9, 10.25)) * 100 + "%)",
    filter: t >= 10.3 ? "brightness(.93)" : "none",
  });
  show("seller", t >= 12.5 && t < 14.5);
  flight(t < 14.5 ? t : 0, [
    [8.4, "first", 12, 339, 57],
    [9, "both", 201, 339, 57],
  ]);
  const site = ease(t, 15, 15.4);
  sel(".telegram").style.opacity = 1 - site;
  sel(".web").style.opacity = site;
}
function frame(i) {
  const t = (i - 36) / 30;
  editorial(i / 30, 0, 17.2);
  inbox(t);
  expand(t);
  const bread = ease(t, 7, 7.5) - ease(t, 7.5, 8);
  const order = ease(t, 13, 13.5) - ease(t, 13.9, 14.4);
  style("mobile", {
    transform:
      "translate(" +
      190 * bread +
      "px," +
      (-400 * bread - 205 * order) +
      "px) scale(" +
      scale * (1 + 0.6 * (bread + order)) +
      ")",
  });
  tip(t, 4.2, 5.4, 1050 + 83 * scale + 34);
  touch(t, taps);
}
