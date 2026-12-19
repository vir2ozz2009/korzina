// Shot cues are frame indices at 30 fps. One continuous order, from the incoming call to the chat.
const receiver =
  '<svg width="39" height="39" viewBox="0 0 24 24" fill="currentColor"><path d="M6.5 1.7c.9-.1 1.45.27 1.72 1.13l1.22 4.11c.24.86.13 1.42-.52 2.05l-1.75 1.6c1.28 2.72 3.44 4.89 6.22 6.23l1.58-1.72c.65-.69 1.26-.85 2.12-.55l4.02 1.28c.91.28 1.27.75 1.18 1.68l-.19 2.46c-.06 1.26-1.04 2.31-2.34 2.34C10.3 22.62 1.25 13.67 1.7 4.23 1.76 3 2.68 1.99 3.96 1.9z"/></svg>';
phone(
  "call",
  `<div id="callScreen">
  <div id="face">А</div><h1>Анна</h1><small>мобильный</small>
  <div class="icons minor"><div>${path("M5 19a9 9 0 1 1 14 0M12 7v6l3 1M2 5l3-3M19 2l3 3M7 21l-1 1M17 21l1 1", 29)}Напомнить</div>
  <div>${path("M12 3c13 0 13 16 0 16h-1l-6 3 1-5C-1 12 3 3 12 3z", 29)}Сообщение</div></div>
  <div class="icons"><div id="decline"><i>${receiver}</i>Отклонить</div><div><i>${receiver}</i>Принять</div></div>
</div>`,
);
const img = (id, name = id, cls = "") => `<img id="${id}" class="${cls}" alt="" src="assets/${name}.webp">`;
const screen = (id, html) => `<div id="${id}" class="screen">${html}</div>`;
phone(
  "notice",
  `<div id="lock"><i class="wave violet"></i><i class="wave sky"></i><i class="wave indigo"></i>
  <div class="key">${path("M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 15v2", 25)}</div><div id="clock">9:41</div>
  <div id="alerts"><div class="alert"><img src="assets/mark.webp" alt=""><div><strong>Лавка у Марины</strong><span>Магазин предлагает замену</span></div><small>сейчас</small></div></div>
  <div class="quick" id="lamp">${path("M7 2h10v5l-3 4v10h-4V11L7 7zM7 6h10M12 13v2", 24)}</div>
  <div class="quick" id="camera">${path("M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0", 26)}</div></div>
  ${screen(
    "orderLayer",
    ["proposal", "pending", "accepted", "time-request"].map((s) => img(s)).join("") +
      '<div id="dimmer"></div>' +
      img("time-open") +
      img("time-selected"),
  )}`,
);
const saleStages = ["packing", "draft", "sent"];
phone(
  "pack",
  screen(
    "packingShot",
    saleStages.map((s) => img(s)).join("") +
      '<div id="shade"></div>' +
      '<div id="drawer">' +
      ["menu", "picker", "quantity"].map((s) => img(s)).join("") +
      "</div>",
  ),
);
phone("approve", screen("salesTime", img("timeProposal") + img("timeAccepted")));
phone(
  "return",
  screen("delivery", img("time-final")) +
    screen("discussion", [0, 1, 2].map((i) => img("dialog" + i, "v2-buyer" + i)).join("")),
);
const questions = ["А можно заменить молоко?", "Можно доставку попозже?", "А почему сумма изменилась?"];
el("incoming").innerHTML = questions
  .map(
    (q, i) =>
      `<div class="card" id="q${i}"><span class="initial">А</span><div><b>Анна</b><p>${q}</p></div><small>сейчас</small></div>`,
  )
  .join("");
const labels = [
  [191, 407, "seller", "Вы предлагаете замену"],
  [413, 550, "buyer", "Покупатель подтверждает"],
  [621, 794, "buyer", "Анна просит перенос"],
  [800, 895, "seller", "Вы подтверждаете перенос"],
  [904, 956, "buyer", "Доставка перенесена"],
  [1038, 1260, "chat", "У каждого заказа свой чат"],
];
const taps = [
  [119, "call", 94, 689.5],
  [225, "pack", 178, 390],
  [276, "pack", 195, 776],
  [317, "pack", 83, 709.5],
  [351, "pack", 195, 776],
  [385, "pack", 195, 658],
  [440, "notice", 188, 339],
  [500, "notice", 274.5, 284.1],
  [661, "notice", 313, 328],
  [706, "notice", 48, 710],
  [749, "notice", 195, 802],
  [858, "approve", 195, 381],
  [1069, "return", 364, 82],
];
const focusPoints = [
  [203, 228, "pack", 79, 364, 199, 51, 13],
  [240, 282, "pack", 20, 754, 350, 44, 22, true],
  [291, 320, "pack", 20, 681, 350, 58, 14],
  [361, 388, "pack", 40, 636, 310, 44, 22],
  [463, 504, "notice", 199, 262, 151, 44, 22],
  [524, 552, "notice", 20, 567, 115, 38, 11],
  [626, 665, "notice", 253, 306, 117, 44, 12],
  [686, 720, "notice", 18, 688, 354, 44, 12],
  [722, 753, "notice", 20, 780, 350, 44, 22],
  [818, 862, "approve", 28, 359, 334, 44, 22],
  [864, 895, "approve", 20, 410, 350, 39, 11],
  [916, 956, "return", 47, 306, 184, 43, 12],
  [1042, 1072, "return", 46, 59, 129, 46, 12],
  [1047, 1073, "return", 344, 62, 40, 40, 20, true],
  [1085, 1134, "return", 91, 80, 130, 29, 8],
];
const marks = focusPoints.map(() => {
  const node = document.createElement("div");
  return node;
});
const span = (n, a, b) => clamp((n - a) / (b - a));
const pulse = (n, a, b, c, d) => ease(n, a, b) - ease(n, c, d);
const alpha = (n, a, b, inLen = 7, outLen = 6) => Math.min(span(n, a, a + inLen), 1 - span(n, b - outLen, b));
function highlight(n) {
  for (const [i, [a, b, id, x, y, w, h, r, hot]] of focusPoints.entries()) {
    const mark = marks[i];
    if (n < a || n >= b) {
      mark.remove();
      continue;
    }
    if (!mark.isConnected) sel("#" + id + " .glass").append(mark);
    mark.className = hot ? "focus hot" : "focus";
    Object.assign(mark.style, {
      left: x + "px",
      top: y + "px",
      width: w + "px",
      height: h + "px",
      borderRadius: r + "px",
      opacity: alpha(n, a, b, 4, 3),
      transform: "scale(" + (1 + 0.052 * (1 - ease(n, a, a + 7))) + ")",
    });
  }
  ring.remove();
  const touch = taps.find(([at]) => n >= at && n < at + 7.2);
  if (!touch) return;
  const [at, id, x, y] = touch,
    age = n - at,
    k = el(id).getBoundingClientRect().width / 416,
    d = (120 - 40 * clamp(age / 4.5)) / k;
  Object.assign(ring.style, {
    left: x + "px",
    top: y + "px",
    width: d + "px",
    height: d + "px",
    opacity: 0.7 * clamp((7.2 - age) / 2.7),
    borderWidth: 9 / k + "px",
  });
  sel("#" + id + " .glass").append(ring);
}
function caption(n) {
  const item = labels.find(([a, b]) => n >= a && n < b);
  if (!item) {
    style("action", { opacity: 0 });
    return;
  }
  const [a, b, role, label] = item;
  if (sel("#action span").textContent !== label) {
    el("action").className = role;
    sel("#action span").textContent = label;
    sel("#action .badge").innerHTML =
      role === "buyer"
        ? "А"
        : role === "seller"
          ? ""
          : path("M20 12c0 4-3.5 7-8 7a9 9 0 0 1-3-.5L4 21l1.4-4.4A7 7 0 0 1 4 12c0-4 3.5-7 8-7s8 3 8 7Z", 55);
  }
  style("action", {
    opacity: alpha(n, a, b, 7, 5),
    transform: "translateX(-50%) scale(" + (0.94 + 0.06 * ease(n, a, a + 8)) + ")",
  });
}
function position(id, zoom, dy) {
  style(id, { transform: `translateY(${dy}px) scale(${scale * zoom})` });
}
function opening(n) {
  const title = pulse(n, 126, 136, 181, 189);
  const fade = 1 - ease(n, 122, 132);
  style("callScreen", { opacity: 1 - 0.72 * ease(n, 122, 133) });
  sel(".minor").style.opacity = 1 - ease(n, 24, 30);
  position("call", 1, -1900 * ease(n, 188, 200));
  style("call", { filter: title ? `blur(${14 * title}px) brightness(${1 - 0.48 * title})` : "none" });
  style("incoming", { opacity: fade });
  [26, 55, 84].forEach((t, i) => {
    const x = ease(n, t - 1, t + 8);
    style("q" + i, { opacity: x, transform: `translateY(${(1 - x) * 38}px) scale(${0.93 + 0.07 * x})` });
  });
  style("title", {
    opacity: alpha(n, 130, 188, 9, 7),
    transform: "translateY(calc(-50% - " + 60 * ease(n, 181, 188) + "px))",
  });
}
function packScene(n) {
  const arrive = ease(n, 188, 200),
    move = ease(n, 225, 241),
    pull = ease(n, 350, 367),
    back = ease(n, 382, 397);
  position(
    "pack",
    1 + 0.53 * move - 0.13 * pull - 0.4 * back,
    1850 * (1 - arrive) - 554 * move + 210 * pull + 344 * back - 1880 * ease(n, 405, 417),
  );
  const layer = pulse(n, 228, 240, 354, 366);
  style("shade", { opacity: layer });
  style("drawer", { display: layer ? "block" : "none", transform: `translateY(${(1 - layer) * 267}px)` });
  show("packing", n < 354);
  show("draft", n >= 354 && n < 388);
  show("sent", n >= 388);
  const choose = ease(n, 279, 290),
    amount = ease(n, 320, 331);
  for (const [name, y, off] of [
    ["menu", 572, -choose],
    ["picker", 498, 1 - choose - amount],
    ["quantity", 561, 1 - amount],
  ]) {
    style(name, {
      display: Math.abs(off) < 1 && layer ? "block" : "none",
      transform: `translateX(${off * 390}px)`,
      clipPath: `inset(${y}px 0 0 round 24px 24px 0 0)`,
    });
  }
}

// The order stays on screen. Move to the next control behind the intertitle.
function bridgeScene(n) {
  const time = pulse(n, 552, 562, 612, 621);
  const chat = pulse(n, 957, 967, 1029, 1038);
  const focus = time + chat;
  style("scene", { filter: focus ? "blur(" + 19 * focus + "px)" : "none" });
  style("veil", { opacity: focus });
  for (const [id, a, b] of [["timeBridge", 552, 621], ["chatBridge", 957, 1038]]) {
    const intro = ease(n, a + 4, a + 13);
    const outro = ease(n, b - 12, b - 3);
    const y = 36 * (1 - intro) - 42 * outro;
    style(id, { opacity: intro - outro, transform: "translate(-50%, calc(-50% + " + y + "px))" });
  }
  const travel = ease(n, 566, 600);
  el("hour").setAttribute("transform", "rotate(" + 60 * travel + " 50 50)");
  el("minute").setAttribute("transform", "rotate(" + 720 * travel + " 50 50)");
  document.querySelectorAll("#chatBridge circle").forEach((dot, i) => {
    const start = 968 + 4 * i;
    dot.style.opacity = ease(n, start, start + 6);
  });
}

// Spread the handoff between the two phones over 20 frames.
function handoff(n, start) {
  const t = span(n, start, start + 20);
  return t * t * (3 - 2 * t);
}
function customerScene(n) {
  const arrive = ease(n, 405, 417),
    zoom = ease(n, 443, 460),
    total = ease(n, 509, 527),
    time = ease(n, 570, 606),
    sheet = pulse(n, 661, 683, 751, 773);
  const leave = handoff(n, 793);
  position(
    "notice",
    1 + 0.46 * zoom + 0.07 * total - 0.13 * time + 0.08 * sheet - 0.4 * leave,
    1850 * (1 - arrive) + 236 * zoom - 579 * total + 547 * time - 760 * sheet - 2500 * leave,
  );
  const open = ease(n, 443, 454);
  style("alerts", { opacity: span(n, 416, 420), transform: "translateY(" + -12 * (1 - ease(n, 416, 422)) + "px)" });
  style("orderLayer", { transform: `translateX(${(1 - open) * 100}%)` });
  style("notice", { color: open > 0.5 ? "#13141a" : "white" });
  show("proposal", n < 503);
  show("pending", n >= 503 && n < 512);
  show("accepted", n >= 512 && n < 752);
  show("time-request", n >= 752);
  const lift = pulse(n, 664, 681, 752, 769);
  style("dimmer", { opacity: lift });
  for (const name of ["time-open", "time-selected"]) {
    style(name, {
      display: lift > 0 && (name === "time-open" ? n < 709 : n >= 709) ? "block" : "none",
      transform: `translateY(${(1 - lift) * 299}px)`,
      clipPath: "inset(556px 0 0 round 24px 24px 0 0)",
    });
  }
}
function approvalScene(n) {
  const arrive = handoff(n, 793),
    leave = handoff(n, 895),
    into = ease(n, 798, 819) - leave;
  position("approve", 1 + 0.46 * into, 2140 * (1 - arrive) + 249 * into - 2540 * leave);
  show("timeProposal", n < 861);
  show("timeAccepted", n >= 861);
}
function conversation(n) {
  const arrive = handoff(n, 895),
    top = ease(n, 980, 1016),
    chat = ease(n, 1072, 1083);
  position("return", 1 + 0.405 * arrive + 0.085 * top, 2180 * (1 - arrive) + 230 * arrive + 118 * top - 43 * chat);
  style("discussion", { transform: `translateX(${(1 - chat) * 100}%)` });
  for (const [i, a] of [1072, 1098, 1162].entries()) {
    // Reveal each incoming bubble under the fixed header.
    const y = i === 1 ? 290.8 : 375.8;
    const fade = i ? ease(n, a - 1, a + 6) : 1;
    style("dialog" + i, {
      display: n >= a ? "block" : "none",
      clipPath: i ? `inset(${y - 1}px 0 ${844 - y - 80}px 0)` : "none",
      transform: "translateY(" + 12 * (1 - fade) + "px)",
      opacity: fade,
    });
  }
}
function frame(n) {
  const end = n >= 1260;
  const phase = 50 + 3.6 * Math.sin((Math.PI * n) / 180);
  style("ground", {
    background: end ? "linear-gradient(#ff004d,#ff7a1a)" : `linear-gradient(#7fd6c2,#b9dc9e ${phase}%,#f3e27a)`,
  });
  show("scene", !end);
  for (const [id, a, b, fn] of [
    ["call", 0, 200, opening],
    ["pack", 188, 417, packScene],
    ["notice", 405, 813, customerScene],
    ["approve", 793, 915, approvalScene],
    ["return", 895, 1260, conversation],
  ]) {
    const live = n >= a && n < b;
    show(id, live);
    if (live) fn(n);
  }
  if (n >= 200) {
    style("title", { opacity: 0 });
    style("incoming", { opacity: 0 });
  }
  highlight(n);
  caption(n);
  bridgeScene(n);
  style("end", { opacity: +end });
  [...el("end").children].forEach((child, i) => {
    child.style.opacity = +(n >= [1260, 1266, 1275, 1284][i]);
    if (!i) child.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 1260, 1266)) + ")";
  });
}
