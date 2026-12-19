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
    capture("overview", "list", "new", "found") +
    capture("detail", "placed", "accepted") +
    capture("assembly", "packing0", "packing1", "packing2", "packing3", "packing4", "ready"),
);
phone("seller", capture("result", "paired"));
phone("buyer", chat);
for (const id of ["buyer", "seller"]) el(id).classList.add("pair");
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
sel("#single .glass").insertAdjacentHTML(
  "beforeend",
  '<div id="veil"></div><div id="options"><img id="replace" alt="" src="assets/replace-alpha.webp"><img id="more" alt="" src="assets/more-alpha.webp"></div>',
);
const sheets = [
  ["replace", 742, 749, 805, 812, 572],
  ["more", 818, 825, 881, 888, 564],
];
function orderOptions(n) {
  const active = sheets.find(([, a, , , d]) => n >= a && n < d);
  show("options", !!active);
  show("veil", !!active);
  if (!active) return;
  const [id, enter, open, leave, close, y] = active;
  const p = ease(n, enter, open) - ease(n, leave, close);
  show("replace", id === "replace");
  show("more", id === "more");
  style("veil", { opacity: 0.4 * p });
  style("options", { transform: "translateY(" + (824 - y) * (1 - p) + "px)" });
}
const taps = [
  [192, 194, 355],
  [366, 134, 260],
  [418, 96, 204],
  [489, 130, 359],
  [692, 195, 682],
  [739, 145, 604],
  [802, 348, 672],
  [815, 364, 78],
  [878, 348, 664],
  [908, 340, 207],
  [926, 340, 264],
  [944, 340, 321],
  [962, 340, 378],
  [1043, 195, 682],
];

// Each annotation is tied to the photographed control in 390 × 764 screen coordinates.
const icons = {
  list: "M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1",
  date: "M3 5h18v16H3zM7 3v5M17 3v5M3 10h18M8 15h2M14 15h2",
  status: "M2 5h20l-8 8v6l-4 2v-8z",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6",
  card: "M9 5H5v16h14V5h-4M9 3h6v4H9zM9 12h6M9 16h4",
  time: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
  check: "M5 12l5 5 9-11",
  pack: "M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5",
  replace: "M3 7h17m-5-5 5 5-5 5M21 17H4m5-5-5 5 5 5",
  more: "M4 12h.5M12 12h.5M20 12h.5",
  ready: "M3 7h18v14H3zM7 7a5 5 0 1 1 10 0M8 14l3 3 5-6",
  payment: "M3 5h18v14H3zM3 10h18M7 15h3",
};
const guides = [
  [208, 264, "list", "Все заказы в одном списке", "above", [[10, 66, 370, 56, 28]]],
  [
    266,
    336,
    "date",
    "Заказы сгруппированы\nпо дате получения",
    "above",
    [
      [9, 243, 172, 35, 15],
      [9, 593, 172, 35, 15],
    ],
  ],
  [338, 400, "status", "Фильтр по статусу", "above", [[81, 184, 107, 52, 26]]],
  [402, 485, "search", "Поиск по номеру,\nимени или телефону", "above", [[9, 129, 320, 50, 25]]],
  [
    505,
    574,
    "card",
    "Управляйте заказом\nпрямо в карточке",
    "below",
    [
      [10, 65, 370, 139, 23],
      [10, 418, 370, 173, 22],
    ],
  ],
  [576, 640, "time", "Можно изменить время выдачи", "above", [[18, 349, 139, 42, 16]]],
  [642, 692, "check", "Примите заказ в работу", "above", [[12, 604, 366, 56, 28]]],
  [748, 805, "replace", "Можно предложить\nпокупателю замену", "above", [[19, 699, 352, 46, 23]]],
  [824, 881, "more", "Можно вернуть статус\nили отменить заказ", "above", [[17, 645, 356, 102, 23]]],
  [902, 969, "pack", "Отмечайте собранные товары", "above", [[10, 78, 370, 291, 22]]],
  [971, 1038, "payment", "Здесь можно записать оплату", "above", [[24, 480, 342, 52, 26]]],
  [1047, 1091, "ready", "Вы завершили сборку", "below", [[10, 65, 370, 139, 23]]],
];
el("overview").insertAdjacentHTML("beforeend", '<div id="cursor"></div>');
sel("#single .glass").insertAdjacentHTML("beforeend", '<div id="spot"></div>');
function annotate(n) {
  const cue = guides.find(([start, end]) => n >= start && n < end);
  if (!cue) {
    style("guide", { opacity: 0 });
    style("spot", { opacity: 0 });
    return;
  }
  const [start, end, icon, txt, side, areas] = cue;
  const guide = el("guide");
  const sheet = sheets.find(([id]) => id === icon);
  const result = icon === "search" && n >= 454;
  const state = result ? "result" : icon;
  if (guide.dataset.cue !== state) {
    el("spot").classList.toggle("sheet", !!sheet);
    guide.dataset.cue = state;
    guide.className = side;
    el("guideText").textContent = txt;
    sel("#guide .ok").innerHTML = path(icons[icon], 48).replace("1.9", "2.25");
    const boxes = (result ? [...areas, [10, 282, 370, 147, 24]] : areas)
      .map(
        ([x, y, w, h, r]) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '"/>',
      )
      .join("");
    el("spot").innerHTML =
      '<svg viewBox="0 0 390 764"><defs><mask id="window"><rect width="390" height="764" fill="white"/><g fill="black">' +
      boxes +
      '</g></mask></defs><rect width="390" height="764" fill="#180617" opacity=".18" mask="url(#window)"/><g fill="none" stroke="#fff" stroke-width="5.5">' +
      boxes +
      '</g><g class="outline">' +
      boxes +
      "</g></svg>";
  }
  const [x, y, w, h] = areas[0],
    bounds = el("spot").getBoundingClientRect();
  const cx = bounds.left + (x + w / 2) * scale;
  const left = Math.max(42, Math.min(1038 - guide.offsetWidth, 540 - guide.offsetWidth / 2));
  const above = side === "above";
  const top = bounds.top + (sheet ? sheet[5] : above ? y : y + h) * scale + (above ? -34 - guide.offsetHeight : 34);
  const a = Math.min(range(n, start, start + 7.5), range(n, end, end - 6));
  const tip = Math.min(guide.offsetWidth - 57, Math.max(57, cx - left)) + "px";
  guide.style.setProperty("--tip", tip);
  style("guide", {
    left: left + "px",
    top: top + "px",
    opacity: a,
    transformOrigin: tip + (above ? " 100%" : " 0"),
    transform: "scale(" + (0.92 + 0.08 * a) + ")",
  });
  style("spot", { opacity: a });
}
function searchList(n) {
  const chars = [427, 434, 441, 448].filter((t) => t <= n).length;
  const edge = [25, 31.5, 40.5, 49.5, 58.5][chars];
  show("list", n < 369);
  show("new", n >= 369 && n < 454);
  show("found", n >= 421);
  // While the number is typed, only reveal the input of the filtered capture.
  style("found", { clipPath: n < 454 ? "inset(132px 64px 588px 12px round 22px)" : "none" });
  let cover = el("cover");
  if (!cover) {
    el("cursor").insertAdjacentHTML(
      "beforebegin",
      '<div id="cover" style="position:absolute;top:192px;height:25px;right:322px;background:white"></div>',
    );
    cover = el("cover");
  }
  show("cover", n >= 421 && chars < 4);
  cover.style.left = edge + "px";
  show("cursor", n >= 421 && n < 476 && (n < 453 || n > 465));
  style("cursor", { left: edge + 0.45 + "px" });
}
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
  const zoom = ease(n, 698, 713) - ease(n, 719, 734);
  const z = scale * (1 + 0.6 * zoom);
  const y = 1700 * (1 - ease(n, -12, 0)) - 1950 * ease(n, 1091, 1103);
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
    ["overview", 195, 503],
    ["detail", 492, 901],
    ["assembly", 890, 1103],
  ]) {
    show(id, n >= start && n < stop);
    style(id, { transform: `translateX(${100 * (1 - ease(n, start, start + 10.5))}%)` });
  }
  show("lock", n < 206);
  show("placed", n < 695);
  show("accepted", n >= 695);
  const state = [911, 929, 947, 965, 1046].filter((at) => n >= at).length;
  ["packing0", "packing1", "packing2", "packing3", "packing4", "ready"].forEach((id, i) => show(id, state === i));
  orderOptions(n);
  searchList(n);
  touches(n);
}
const pairScale = 1180 / 970,
  offset = 208 * pairScale + 20;
function duo(n) {
  const y = 1600 * (1 - ease(n, 1103, 1115) + ease(n, 1241, 1253));
  for (const [id, d] of [
    ["buyer", 1],
    ["seller", -1],
  ])
    style(id, { transform: `translate(${d * offset}px,${y}px) scale(${pairScale})` });
  const arrive = range(n, 1114, 1118);
  style("note", { opacity: arrive, transform: `translateY(${12 * (1 - ease(n, 1114, 1121))}px)` });
  const fade = range(n, 1121, 1128.5);
  const a = Math.min(fade, range(n, 1237, 1231));
  const bubble = el("note").getBoundingClientRect(),
    caption = el("pa");
  const tip = bubble.left + bubble.width / 2 - 540 + caption.offsetWidth / 2;
  caption.style.setProperty("--to", tip + "px");
  el("note").style.setProperty("--light", a);
  style("pa", {
    top: bubble.top - caption.offsetHeight - 36 + "px",
    opacity: a,
    transform: "translateX(-50%) scale(" + (0.92 + 0.08 * fade) + ")",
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
  const phase = 50 + 3.6 * Math.sin((Math.PI * (Math.min(n, 1356) - 1176)) / 180);
  style("ground", { background: `linear-gradient(180deg,#ff004d,#ff3d34 ${phase}%,#ff7a1a)` });
  show("single", n < 1103);
  show("seller", n >= 1103 && n < 1253);
  show("buyer", n >= 1103 && n < 1253);
  if (n < 1103) device(n);
  annotate(n);
  const fade = Math.min(range(n, 16, 23.5), range(n, 119, 113));
  style("arrival", {
    top: (n < 195 ? el("alert11").getBoundingClientRect().top - 157 : 0) + "px",
    opacity: fade,
    transform: "translateX(-50%) scale(" + (0.92 + 0.08 * fade) + ")",
  });

  if (n >= 1103 && n < 1253) duo(n);
  else style("pa", { opacity: 0 });
  const up = range(n, 1347, 1353);
  style("title", {
    opacity: Math.min(range(n, 1250.6, 1259.6), 1 - up),
    transform: "translateY(calc(-50% - " + 60 * up + "px))",
  });
  sel("#title svg").style.transform = "scale(" + (0.82 + 0.18 * ease(n, 1251, 1264)) + ")";
  style("end", { opacity: +(n >= 1356) });
  [...el("end").children].forEach((o, i) => {
    o.style.opacity = +(n >= [1356, 1362, 1380][i]);
    if (!i) o.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 1356, 1362)) + ")";
  });
}
