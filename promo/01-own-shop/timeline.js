const rows = [...document.querySelectorAll(".row")];
const ring = document.createElement("div");
ring.id = "ring";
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
for (const [index, mark] of [...document.querySelectorAll(".ok")].entries())
  mark.innerHTML = path("M5 12l5 5 9-11", index ? 44 : 56).replace("1.9", "2.8");
el("before").insertAdjacentHTML("afterbegin", path(icons[2], 46).replace('fill="none"', 'fill="currentColor"'));
const taps = [
  [3.2, "chats", ".row"],
  [6.6, "buyer", ".open"],
  ...[9.2, 9.8, 10.4, 11.2].map((t, i) => [t, "buyer", targets[["shop", "first", "both", "cart"][i]]]),
  [14.2, "vendor", "#notice"],
];
function pointTip(t, id, start, end) {
  const item = el(id),
    alpha = clamp((t - start) / 0.25);
  item.style.opacity = Math.min(alpha, clamp((end - t) / 0.2));
  item.style.transform = "translateX(-50%) scale(" + (0.92 + 0.08 * alpha) + ")";
}
function frame(i) {
  const sec = i / 30,
    t = (i - 36) / 30;
  const offset = 3.6 * Math.sin((Math.PI * sec) / 6);
  el("ground").style.background = "linear-gradient(#ff004d 0%,rgb(255,61,51) " + (50 + offset) + "%,#ff7a1a 100%)";
  const intro = 1 - clamp((sec - 0.95) / 0.25),
    up = clamp((sec - 0.9) / 0.2);
  el("scene").style.filter = intro ? "blur(" + intro * 31 + "px) brightness(" + (1 - 0.45 * intro) + ")" : "none";
  el("title").style.opacity = Math.min(clamp((sec - 0.12) / 0.3), 1 - up);
  el("title").style.transform = "translateY(calc(-50% - " + up * 60 + "px))";
  const p = ease(t, 6, 6.4),
    q = ease(t, 12, 12.4),
    r = ease(t, 16, 16.4);
  const bread = ease(t, 7.6, 8.1) - ease(t, 8.3, 8.8);
  const order = ease(t, 14.6, 15.1) - ease(t, 15.3, 15.8);
  for (const [id, shift, m, x, y] of [
    ["chats", -p, 0, 0, 0],
    ["buyer", 1 - p - q, bread, 190, -350],
    ["vendor", 1 - q - r, order, 0, -190],
    ["browser", 1 - r, 0, 0, 0],
  ]) {
    const obj = el(id);
    obj.style.display = Math.abs(shift) === 1 || t >= 17.5 ? "none" : "block";
    obj.style.transform =
      "translate(" + x * m + "px," + (1850 * shift + y * m) + "px) scale(" + scale * (1 + 0.6 * m) + ")";
  }
  rows.forEach((row, j) => {
    const k = 4 - j;
    const u = ease(t, arrivals[k], arrivals[k] + 0.26);
    const y = arrivals.slice(k + 1).reduce((sum, v) => sum + 99 * ease(t, v, v + 0.26), -99 * (1 - u));
    row.style.transform = "translateY(" + y + "px)";
    row.style.opacity = u;
  });
  const count = arrivals.filter((a) => a <= t).length;
  el("count").textContent = counts[count - 1] || "";
  visible("count", count > 0);
  sel(".outgoing").style.transform = "translateX(" + 100 * (1 - ease(t, 3.3, 3.65)) + "%)";
  const card = sel(".outgoing .store");
  card.style.opacity = clamp((t - 4.4 + 0.033) / 0.15);
  if (t >= 4.6 && t <= 6) {
    const box = card.getBoundingClientRect();
    el("pa").style.left = box.x + box.width / 2 + "px";
    el("pa").style.top = box.bottom + 34 + "px";
  }
  pointTip(t, "pa", 4.6, 6);
  pointTip(t, "ps", 12.5, 14);
  // The initial touch highlights the button. The Mini App sheet starts at 7.0.
  sel(".incoming .open").style.filter = t >= 6.7 && t < 7.02 ? "brightness(.89)" : "none";
  visible("shop", t >= 7);
  visible("first", t >= 9.3);
  visible("both", t >= 9.9);
  visible("cart", t >= 10.5);
  visible("done", t >= 11.6);
  const sheet = 1 - ease(t, 7, 7.4);
  el("shop").style.transform = "translateY(" + sheet * 100 + "%)";
  el("shop").style.borderRadius = sheet * 28 + "px";
  el("cart").style.transform = "translateX(" + (1 - ease(t, 10.5, 10.85)) * 100 + "%)";
  el("cart").style.filter = t >= 11.3 && t < 11.6 ? "brightness(.96)" : "none";
  const note = ease(t, 12.3, 12.55);
  el("notice").style.transform = "translateY(" + -444 * (1 - note) + "px)";
  el("notice").style.opacity = note;
  const slide = ease(t, 14.3, 14.65);
  el("seller").style.transform = "translateX(" + (1 - slide) * 100 + "%)";
  el("vendor").style.color = slide < 0.5 ? "white" : "#111";
  sel("#vendor .status span").style.opacity = slide < 0.5 ? 0 : 1;
  const cross = ease(t, 16.6, 17);
  sel("#site .telegram").style.opacity = 1 - cross;
  sel("#site .web").style.opacity = cross;
  ring.remove();
  for (const [start, id, target] of taps)
    if (t >= start && t < start + 0.24) {
      const glass = sel("#" + id + " .glass");
      let x, y;
      if (typeof target === "string") {
        const box = glass.querySelector(target).getBoundingClientRect(),
          rect = glass.getBoundingClientRect();
        x = (box.x + box.width / 2 - rect.x) / scale;
        y = (box.y + box.height / 2 - rect.y) / scale;
      } else [x, y] = [target[0], target[1] + 88];
      const d = (120 - 40 * clamp((t - start) / 0.15)) / scale;
      Object.assign(ring.style, {
        left: x + "px",
        top: y + "px",
        width: d + "px",
        height: d + "px",
        opacity: 0.6 * clamp((start + 0.24 - t) / 0.09),
      });
      glass.append(ring);
    }
  el("end").style.opacity = t >= 17.5 ? 1 : 0;
  Array.from(el("end").children).forEach((o, j) => {
    const start = 17.5 + [0, 0.2, 0.5, 0.8][j];
    o.style.opacity = t >= start ? 1 : 0;
    if (!j) o.style.transform = "scale(" + (0.8 + 0.2 * ease(t, 17.5, 17.7)) + ")";
  });
}
