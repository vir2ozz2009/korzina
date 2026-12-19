const notices = [
  [11, "Новый заказ №1042 · 1 870 ₽"],
  [60, "№1043 · 640 ₽"],
  [109, "№1044 · 2 150 ₽"],
];
const lock = `<div id="lock">
  <i class="wave violet"></i><i class="wave sky"></i><i class="wave indigo"></i>
  <div class="key">${path("M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 15v2", 25)}</div>
  <div id="clock">9:41</div>
  <div id="alerts">${notices.map(([at, text]) => `<div class="alert" id="alert${at}"><img src="assets/mark.png" alt=""><i class="badgeTG"><svg viewBox="0 0 100 100"><use href="#telegram"/></svg></i><div><strong>Лавка у Марины</strong><span>${text}</span></div><small>сейчас</small></div>`).join("")}</div>
  <div class="quick" id="lamp">${path("M7 2h10v5l-3 4v10h-4V11L7 7zM7 6h10M12 13v2", 24)}</div>
  <div class="quick" id="camera">${path("M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0", 26)}</div></div>`;
const pin = path("M7 17 18 6M7 6h11v11", 15);
const chat = `<div class="chat"><header><div class="back">${path("M15 5l-7 7 7 7", 30)}</div>
<b>Лавка у Марины</b><small>@marina_lavka_bot</small><img alt="" src="assets/mark.png"></header>
<div id="note">
  <div class="message">Лавка у Марины<br>Заказ №1042<strong>Заказ готов к выдаче</strong>1 870 ₽ · Не оплачен<br>Сегодня, 19 декабря ·<br>12:00–14:00 · Самовывоз<br>ул. Садовая, 12<time>9:41</time></div>
  <div class="actions"><div>Маршрут${pin}</div><div>Открыть заказ${pin}</div></div>
</div>
<div class="composer"><div class="menu">Меню</div>${path("M8 12l7-7q5-3 6 1q1 2-2 5l-8 8q-6 6-9 0q-2-4 2-8l9-9M7 15l9-9")}<div>Сообщение</div>${path("M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 10a7 7 0 0 0 14 0M12 17v5")}</div></div>`;
const capture = (id, ...names) =>
  `<div id="${id}" class="capture">${names.map((k) => `<img id="${k}" alt="" src="assets/${k}.webp">`).join("")}</div>`;
phone(
  "single",
  lock +
    capture("overview", "list") +
    capture("detail", "placed", "accepted") +
    capture("assembly", "packing0", "packing1", "packing2", "packing3", "packing4", "ready"),
);
phone("seller", capture("result", "paired"));
phone("buyer", chat);
for (const id of ["buyer", "seller"]) el(id).classList.add("pair");
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
sel("#pa .ok").innerHTML = sel("#arrival .ok").innerHTML;
const taps = [
  [192, 194, 355],
  [228, 130, 359],
  [282, 195, 682],
  [348, 340, 207],
  [366, 340, 264],
  [384, 340, 321],
  [402, 340, 378],
  [426, 195, 682],
];
const range = (n, from, to) => clamp((n - from) / (to - from));
function touches(n) {
  ring.remove();
  for (const [start, x, y] of taps) {
    const age = n - start;
    if (age < 0 || age >= 7.2) continue;
    const diam = (120 - 40 * clamp(age / 4.5)) / scale;
    Object.assign(ring.style, {
      left: x + "px",
      top: y + "px",
      width: diam + "px",
      height: diam + "px",
      opacity: 0.6 * clamp((7.2 - age) / 2.7),
    });
    sel("#single .glass").append(ring);
  }
}
function device(n) {
  const zoom = ease(n, 288, 303) - ease(n, 309, 324);
  const z = scale * (1 + 0.6 * zoom);
  const y = 1700 * (1 - ease(n, -12, 0)) - 1950 * ease(n, 444, 456);
  // Keep the status text well inside the frame during the close-up.
  style("single", {
    transform: `translate(${27 * zoom}px,${y + 355 * zoom}px) scale(${z})`,
    color: n < 200 ? "white" : "#13141a",
  });
  const status = sel("#single .status span");
  status.style.visibility = n < 200 ? "hidden" : "visible";
  notices.forEach(([at]) =>
    style("alert" + at, {
      opacity: range(n, at - 3, at + 2),
      transform: "translateY(" + 12 * (1 - ease(n, at - 3, at + 5)) + "px)",
    }),
  );
  for (const [id, start, stop] of [
    ["overview", 195, 242],
    ["detail", 231, 341],
    ["assembly", 330, 456],
  ]) {
    show(id, n >= start && n < stop);
    style(id, { transform: `translateX(${100 * (1 - ease(n, start, start + 10.5))}%)` });
  }
  show("lock", n < 206);
  show("placed", n < 285);
  show("accepted", n >= 285);
  const state = [351, 369, 387, 405, 429].filter((at) => n >= at).length;
  ["packing0", "packing1", "packing2", "packing3", "packing4", "ready"].forEach((id, i) => show(id, state === i));
  touches(n);
}
const pairScale = 1180 / 970,
  offset = 208 * pairScale + 20;
function duo(n) {
  const y = 1600 * (1 - ease(n, 456, 468) + ease(n, 594, 606));
  for (const [id, d] of [
    ["buyer", 1],
    ["seller", -1],
  ])
    style(id, { transform: `translate(${d * offset}px,${y}px) scale(${pairScale})` });
  const arrive = range(n, 467, 471);
  style("note", { opacity: arrive, transform: `translateY(${12 * (1 - ease(n, 467, 474))}px)` });
  const fade = range(n, 474, 481.5);
  style("pa", {
    top: el("note").getBoundingClientRect().top - 158 + "px",
    opacity: Math.min(fade, range(n, 552, 546)),
    transform: `scale(${0.92 + 0.08 * fade})`,
  });
}
const introduction = 84;
function frame(absolute) {
  const n = absolute - introduction;
  const leave = range(absolute, 64, 73);
  style("intro", {
    opacity: 1 - leave,
    transform: "translateY(" + -60 * leave + "px)",
  });
  sel("#intro .art").style.transform = "scale(" + (0.88 + 0.12 * ease(absolute, 0, 10)) + ")";
  style("plane", { transform: "scale(" + (0.9 + 0.1 * ease(absolute, 3, 13)) + ")" });
  const phase = 50 + 3.6 * Math.sin((Math.PI * (Math.min(n, 636) - 636)) / 180);
  style("ground", { background: `linear-gradient(180deg,#ff004d,#ff3d34 ${phase}%,#ff7a1a)` });
  show("single", n < 456);
  show("seller", n >= 456 && n < 606);
  show("buyer", n >= 456 && n < 606);
  if (n < 456) device(n);
  const fade = Math.min(range(n, 16, 23.5), range(n, 119, 113));
  style("arrival", {
    top: (n < 195 ? el("alert11").getBoundingClientRect().top - 157 : 0) + "px",
    opacity: fade,
    transform: "translateX(-50%) scale(" + (0.92 + 0.08 * fade) + ")",
  });

  if (n >= 456 && n < 606) duo(n);
  else style("pa", { opacity: 0 });
  const up = range(n, 627, 633);
  style("title", {
    opacity: Math.min(range(n, 603.6, 612.6), 1 - up),
    transform: "translateY(calc(-50% - " + 60 * up + "px))",
  });
  style("end", { opacity: +(n >= 636) });
  [...el("end").children].forEach((o, i) => {
    o.style.opacity = +(n >= [636, 642, 660][i]);
    if (!i) o.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 636, 642)) + ")";
  });
}
