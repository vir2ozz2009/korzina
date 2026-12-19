// One frame = 1/30 second. The start and end title are included.
const image = (name, ext = "webp") => '<img alt="" id="' + name + '" src="assets/' + name + "." + ext + '">';
const badge = (id) => '<div class="halo" id="' + id + '"></div>';
const panel = (inside) => '<div class="screen">' + inside + "</div>";
phone("fruit", panel(image("berry") + image("waiting") + image("confirmed") + badge("askHalo")));
phone("seller", panel(image("catalog") + badge("countHalo")));
const pin = path("M7 17 18 6M7 6h11v11", 16);
const chat = `<div class="chat"><header><div class="back">${path("M15 5l-7 7 7 7", 30)}</div>
<b>Лавка у Марины</b><small>@marina_lavka_bot</small><img alt="" src="assets/mark.png"></header>
<div id="note">
 <div class="today">Сегодня</div>
 <div class="message">Лавка у Марины<br><span class="subject">Привезли: Клубника</span><br>500 г<time>9:41</time></div>
 <div class="actions"><div id="open">Открыть товар${pin}</div></div>
</div>
<div class="composer"><div class="menu">Меню</div>${path("M8 12l7-7q5-3 6 1q1 2-2 5l-8 8q-6 6-9 0q-2-4 2-8l9-9M7 15l9-9")}<div>Сообщение</div>${path("M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 10a7 7 0 0 0 14 0M12 17v5")}</div></div>`;
phone(
  "buyer",
  chat +
    '<div id="veil"></div><div id="shop">' +
    image("available", "png") +
    image("added", "png") +
    "</div>",
);
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const taps = [
  [174, "fruit", 85.35, 788],
  [591, "buyer", 172, 711],
  [648, "buyer", 133, 786],
];
function touch(n) {
  ring.remove();
  const evt = taps.find(([start]) => n >= start && n - start < 7.2);
  if (!evt) return;
  const [start, device, x, y] = evt,
    age = n - start;
  const glass = sel("#" + device + " .glass");
  const k = glass.getBoundingClientRect().width / 390;
  const d = (120 - 40 * clamp(age / 4.5)) / k;
  Object.assign(ring.style, {
    left: x + "px",
    top: y + "px",
    width: d + "px",
    height: d + "px",
    borderWidth: 7 / k + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  glass.append(ring);
}
const explain = [
  [105, 176, "#askHalo", true, "Покупатель просит привезти ещё"],
  [311, 420, "#countHalo", false, "Клубнику ждут <em>12 человек.</em><br>Вы можете заказать ещё"],
  [489, 573, "#note", true, "Товар поступил. Бот пишет<br>покупателю в Telegram"],
];
function caption(n) {
  const active = explain.find(([lo, hi]) => n >= lo && n < hi);
  if (!active) {
    style("pa", { opacity: 0 });
    return;
  }
  const [lo, hi, target, above, label] = active;
  const b = sel(target).getBoundingClientRect();
  const p = clamp((n - lo) / 7.5);
  const pointer = b.x + b.width / 2;
  const item = el("pa");
  sel("#pa span").innerHTML = label;
  item.classList.toggle("above", above);
  const w = item.offsetWidth;
  const left = Math.min(1032 - w, Math.max(48, 540 - w / 2));
  item.style.setProperty("--tip", pointer - left + "px");
  const y = above ? b.top - 36 - item.offsetHeight : b.bottom + 36;
  style("pa", {
    top: y + "px",
    left: left + "px",
    opacity: Math.min(p, clamp((hi - n) / 6)),
    transform: "scale(" + (0.92 + 0.08 * p) + ")",
  });
}
function frame(n) {
  const end = n >= 708;
  const mid = 50 + 3.6 * Math.sin((n * Math.PI) / 180);
  style("ground", {
    background: end
      ? "linear-gradient(#ff004d,#ff7a1a)"
      : "linear-gradient(#7fd6c2,#b9dc9e " + mid + "%,#f3e27a)",
  });
  const up = ease(n, 45, 51);
  style("title", {
    opacity: clamp((n - 3.6) / 9) * (1 - up),
    transform: "translateY(calc(-50% - " + 60 * up + "px))",
  });
  show("scene", !end);
  style("end", { opacity: +end });
  [...el("end").children].forEach((node, i) => {
    node.style.opacity = +(n >= [708, 714, 723, 732][i]);
    if (!i) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 708, 714)) + ")";
  });
  if (end) {
    style("pa", { opacity: 0 });
    ring.remove();
    return;
  }
  const a = ease(n, 90, 105) - ease(n, 237, 252);
  const b = ease(n, 300, 315) - ease(n, 420, 435);
  const c = ease(n, 477, 492) - ease(n, 573, 588);
  const d = ease(n, 630, 645) - ease(n, 690, 705);
  const blur = 1 - ease(n, 46.5, 54);
  const transform = (x, y, k) => "translate(" + x + "px," + y + "px) scale(" + scale * k + ")";
  style("fruit", {
    display: n < 264 ? "block" : "none",
    filter: blur ? "blur(" + blur * 13 + "px) brightness(" + (1 - 0.45 * blur) + ")" : "none",
    transform: transform(0, -635 * a - 1960 * ease(n, 252, 264), 1 + 0.6 * a),
  });
  style("seller", {
    display: n >= 264 && n < 447 ? "block" : "none",
    transform: transform(0, 1790 * (1 - ease(n, 264, 276)) - 1950 * ease(n, 435, 447) - 96 * b, 1 + 0.6 * b),
  });
  style("buyer", {
    display: n >= 447 ? "block" : "none",
    transform: transform(0, 1790 * (1 - ease(n, 447, 459)) - 558 * c - 615 * d, 1 + 0.6 * (c + d)),
  });
  show("berry", n < 177);
  show("waiting", n >= 177 && n < 180);
  show("confirmed", n >= 180);
  style("askHalo", { opacity: clamp((n - 98) / 8) * clamp((178 - n) / 3) });
  style("countHalo", { opacity: clamp((n - 305) / 8) * clamp((422 - n) / 5) });
  const arrival = ease(n, 468, 478);
  style("note", { opacity: arrival, transform: "translateY(" + (1 - arrival) * 58 + "px)" });
  const enter = ease(n, 594, 606);
  style("veil", { opacity: enter });
  style("shop", { display: enter ? "block" : "none", transform: "translateY(" + (1 - enter) * 805 + "px)" });
  show("added", n >= 651);
  touch(n);
  caption(n);
}
