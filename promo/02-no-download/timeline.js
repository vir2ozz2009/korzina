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

const chat =
  '<div class="chat"><header><div class="back">' +
  path("M15 5l-7 7 7 7") +
  'Чаты</div><b>Лена</b><div class="avatar">Л</div>' +
  "<small>в сети</small></header>" +
  '<div class="dialog"><div class="msg">Тут самая вкусная выпечка<time>9:41</time></div>' +
  '<div class="store"><b><img src="frames/mark.png">Лавка у Марины</b>' +
  '<div class="open">Открыть магазин</div></div></div>' +
  '<div class="composer">' +
  path("M8 12l7-7q5-3 6 1q1 2-2 5l-8 8q-6 6-9 0q-2-4 2-8l9-9M7 15l9-9") +
  "<div>Сообщение</div>" +
  path("M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 10a7 7 0 0 0 14 0M12 17v5") +
  "</div></div>";
const topBar =
  '<div class="mini"><div class="panel telegram">Закрыть<strong>Лавка у Марины</strong>' +
  path("M2 12a10 10 0 0 1 20 0a10 10 0 0 1-20 0M7 12h.1M12 12h.1M17 12h.1") +
  "</div></div>";

const tasks = [
  ["Скачать приложение", "· 148 МБ", "M12 3v12m-5-5 5 5 5-5 M3 15v3q0 3 3 3h12q3 0 3-3v-3"],
  [
    "Регистрация:",
    "почта, пароль, код",
    "M3 21v-2a6 5 0 0 1 6-5h3a6 5 0 0 1 6 5v2M14.5 7a4 4 0 1 0-8 0 4 4 0 1 0 8 0M20 5v6m-3-3h6",
  ],
];
const introCards =
  '<div id="intro"><div id="cards">' +
  tasks
    .map(
      ([a, b, d]) =>
        '<div class="task"><i>' + path(d, 32) + "</i><div><b>" + a + "</b><span>" + b + "</span></div></div>",
    )
    .join("") +
  "</div></div>";
const shop =
  '<div class="shot" id="shop"><img id="catalog" src="frames/shop.png"><img src="frames/controls.png">' +
  topBar +
  "</div>";
const shot = (id) =>
  '<div class="shot" id="' + id + '"><img src="frames/' + id + '.png">' + topBar + "</div>";
phone("buyer", chat + introCards + shop + ["added", "cart", "success", "linked", "done"].map(shot).join(""));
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

sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const taps = [
  [3.5, "buyer", ".open"],
  [7.2, "buyer", targets.plus],
  [8, "buyer", targets.cart],
  [9, "buyer", targets.login],
  [12.4, "buyer", targets.next],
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

  el("ground").style.background =
    t < 15
      ? "linear-gradient(#FF8FA3 0%,#ffaa97 " + (50 + offset) + "%,#FFC48A 100%)"
      : "linear-gradient(#ff004d,#ff7a1a)";
  const intro = 1 - clamp((sec - 0.95) / 0.25),
    up = clamp((sec - 0.9) / 0.2);
  el("scene").style.filter = intro
    ? "blur(" + intro * 31 + "px) brightness(" + (1 - 0.45 * intro) + ")"
    : "none";
  el("title").style.opacity = Math.min(clamp((sec - 0.12) / 0.3), 1 - up);
  el("title").style.transform = "translateY(calc(-50% - " + up * 60 + "px)) scaleX(.748)";

  visible("intro", t < 2.5);
  el("cards").style.setProperty("--strike", clamp((t - 1.2) / 0.3));
  el("cards").style.transform = "translateY(" + 600 * ease(t, 1.8, 2.2) + "px)";
  el("intro").style.opacity = 1 - ease(t, 1.8, 2.2);
  sel(".dialog").style.opacity = t >= 2.5 ? 1 : 0;
  sel(".open").style.filter = t >= 3.6 && t < 3.94 ? "brightness(.88)" : "none";
  for (const [key, start] of Object.entries({
    shop: 3.9,
    added: 7.3,
    cart: 8.1,
    success: 9.5,
    linked: 12.5,
    done: 12.8,
  }))
    visible(key, t >= start);
  const sheet = 1 - ease(t, 3.9, 4.3);
  el("shop").style.transform = "translateY(" + sheet * 100 + "%)";
  el("shop").style.borderRadius = sheet * 28 + "px";
  const u = clamp((t - 4.6) / 2);
  el("catalog").style.transform = "translateY(" + -400 * u * u * (3 - 2 * u) + "px)";
  el("catalog").style.setProperty("--crop", 400 - 400 * u * u * (3 - 2 * u) + "px");
  el("cart").style.transform = "translateX(" + (1 - ease(t, 8.1, 8.45)) * 100 + "%)";
  el("cart").style.filter = t >= 9.1 ? "brightness(.958)" : "none";
  el("linked").style.filter = "brightness(.96)";
  // Zoom at the actual confirmation because the cart hides the identity after sign-in.
  const zoom = ease(t, 9.6, 10.1) - ease(t, 10.9, 11.4);
  const y = targets.toast[1] + 88 - 422;
  const panY = -(y * scale * 1.6 - 242) * zoom;
  const factor = scale * (1 + 0.6 * zoom);
  el("buyer").style.transform = "translateY(" + panY + "px) scale(" + factor + ")";
  el("buyer").style.display = t >= 15 ? "none" : "block";
  pointTip(t, "pa", 9.6, 11.4);
  el("pa").style.top = 1050 + panY + (y - 21.5) * factor - 160 + "px";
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
  el("end").style.opacity = t >= 15 ? 1 : 0;
  Array.from(el("end").children).forEach((o, j) => {
    const start = 15 + [0, 0.2, 0.5, 0.8][j];
    o.style.opacity = t >= start ? 1 : 0;
    if (!j) o.style.transform = "scale(" + (0.8 + 0.2 * ease(t, 15, 15.2)) + ")";
  });
}
