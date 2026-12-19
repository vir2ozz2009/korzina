// One timeline in integer frame numbers, 30 frames per second.
const img = (name, kind = "") => '<img id="' + name + '" class="' + kind + '" alt="" src="assets/' + name + '.webp">';
const series = Array.from({ length: 20 }, (_, i) => "type" + i);
phone(
  "seller",
  '<div id="viewport">' +
    ["blank", "photo", "target", "confirm", "history"].map((k) => img(k)).join("") +
    series.map((k) => img(k, "typing")).join("") +
    '<i id="caret"></i><div id="shadePicker"></div>' +
    img("pick") +
    "</div>",
);
const pin = path("M7 17 18 6M7 6h11v11", 15);
const chat = `<div class="chat"><header><div class="back">${path("M15 5l-7 7 7 7", 30)}</div>
<b>Лавка у Марины</b><small>@marina_lavka_bot</small><img alt="" src="assets/mark.png"></header>
<div id="note">
 <div class="message"><img src="assets/strawberry.webp" alt=""><span>Клубника уже здесь!</span><time>9:41</time></div>
 <div class="actions"><div>Открыть товар${pin}</div></div>
</div>
<div class="composer"><div class="menu">Меню</div>${path("M8 12l7-7q5-3 6 1q1 2-2 5l-8 8q-6 6-9 0q-2-4 2-8l9-9M7 15l9-9")}<div>Сообщение</div>${path("M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 10a7 7 0 0 0 14 0M12 17v5")}</div></div>`;
phone("buyer", chat + '<div id="veil"></div><div id="shop">' + img("product") + img("in-cart") + "</div>");
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const caretX = [
  44, 55.25, 64.76, 73.92, 83.59, 93.35, 103.15, 112.26, 121.44, 125.47, 134.89, 148.43, 157.56, 161.58, 169.76, 180.08,
  189.25, 198.57, 207.84, 212.98,
];
const taps = [
  [12, 152, 373],
  [90, 76, 171],
  [114, 38, 554],
  [159, 121, 476],
  [228, 195, 720],
  [249, 276.5, 429.5],
  [396, 184, 660],
  [477, 133, 732],
];
function touches(n, magnification) {
  ring.remove();
  const event = taps.find(([at]) => n >= at && n - at < 7.2);
  if (!event) return;
  const [at, x, y] = event,
    age = n - at;
  const d = (120 - 40 * clamp(age / 4.5)) / (scale * magnification);
  Object.assign(ring.style, {
    left: x + "px",
    top: 54 + y + "px",
    width: d + "px",
    height: d + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  sel(n < 315 ? "#seller .glass" : "#buyer .glass").append(ring);
}
function form(n) {
  // Draw the live field (including its counter) using a clip captured for each character.
  const typing = n >= 15 && n < 93;
  const count = Math.min(19, Math.max(0, Math.floor((n - 30) / 2.5)));
  show("blank", n < 93 || n >= 252);
  series.forEach((name, i) => show(name, typing && count === i));
  style("caret", {
    display: typing && (n - 15) % 16 < 10 ? "block" : "none",
    top: "361px",
    left: caretX[count] + "px",
    height: "22px",
  });
  // Scroll the selected row into the centre while the picker slides down.
  const move = 158 * ease(n, 162, 177);
  const moving = n >= 162 && n < 177;
  show("photo", n >= 93 && n < 177);
  show("target", n >= 162 && n < 231);
  style("photo", { transform: moving ? "translateY(" + -move + "px)" : "none" });
  style("target", {
    transform: "translateY(" + (158 - move) + "px)",
    clipPath: moving ? "inset(68px 0 0)" : "none",
  });
  const sheet = ease(n, 117, 129) - ease(n, 162, 174);
  style("shadePicker", { opacity: sheet });
  show("pick", sheet > 0);
  style("pick", { transform: "translateY(" + (1 - sheet) * 473 + "px)" });
  show("confirm", n >= 231 && n < 252);
  el("seller").classList.toggle("dim", n >= 231 && n < 252);
  style("seller", { "--sheet": sheet });
  // The real composer clears, then scrolls to the new item beneath the fixed header.
  const scroll = n < 252 ? 0 : 158 + 166 * ease(n, 252, 261);
  show("history", n >= 252);
  style("history", {
    transform: "translateY(" + (324 - scroll) + "px)",
    clipPath: "inset(" + Math.max(68, scroll - 256) + "px 0 78px)",
  });
  style("blank", {
    transform: "translateY(" + -scroll + "px)",
    clipPath: scroll ? "inset(" + (68 + scroll) + "px 0 0px)" : "none",
  });
  show("chrome", moving || n >= 252);
}
el("shadePicker").insertAdjacentHTML(
  "beforebegin",
  '<img id="chrome" src="assets/history.webp" alt="" style="clip-path:polygon(0 0,100% 0,100% 100%,0 100%,0 690px,100% 690px,100% 68px,0 68px)">',
);
function telegram(n) {
  show("note", n >= 327);
  sel(".actions div").style.background = n >= 399 ? "#173a36ce" : "#25524d99";
  const open = ease(n, 405, 417);
  style("veil", { opacity: open });
  style("shop", { transform: "translateY(" + 801 * (1 - open) + "px)" });
  show("product", n < 480);
  show("in-cart", n >= 480);
}
function broadcast(n) {
  const end = n >= 570;
  backdrop(n + 240, end);
  show("scene", !end);
  show("seller", n < 327);
  show("buyer", n >= 315 && !end);
  const zoom = ease(n, 261, 276) - ease(n, 288, 303);
  const swap = ease(n, 315, 327);
  style("seller", {
    transform:
      "translate(" + zoom + "px," + (-244 * zoom - 1890 * swap) + "px) scale(" + scale * (1 + 0.6 * zoom) + ")",
  });
  // Hold the price, Add button and cart in the same shot across the change in quantity.
  const detail = ease(n, 438, 453) - ease(n, 544, 559);
  const magnification = 1 + 0.6 * detail;
  style("buyer", {
    transform: "translateY(" + (1890 * (1 - swap) - 605 * detail) + "px) scale(" + scale * magnification + ")",
  });
  if (n < 327) form(n);
  if (n >= 315 && !end) telegram(n);
  touches(n, magnification);
  const sellerHint = n < 315;
  const result = n >= 480;
  const [begin, until, label] = result
    ? [489, 543, "Клубника в корзине"]
    : sellerHint
      ? [60, 111, "Одна рассылка для всех"]
      : [327, 396, "От вашего бота"];
  sel("#pa span").textContent = label;
  el("pa").style.setProperty("--tip", result ? "calc(50% - 171px)" : "50%");
  if (n >= 489 && n < 543) {
    const rect = el("in-cart").getBoundingClientRect();
    style("pa", { top: rect.top + (rect.height * 708) / 768 - 157 + "px" });
  }
  const pop = clamp((n - begin) / 7.5);
  style("pa", {
    opacity: Math.min(pop, clamp((until - n) / 6)),
    transform: "translateX(-50%) scale(" + (0.92 + 0.08 * pop) + ")",
  });
  if (n >= 60 && n < 111) style("pa", { top: el("viewport").getBoundingClientRect().top + 696 * scale - 157 + "px" });
  if (n >= 327 && n < 396) style("pa", { top: el("note").getBoundingClientRect().top - 157 + "px" });
  style("end", { opacity: +end });
  [...el("end").children].forEach((node, i) => {
    node.style.opacity = +(n >= [570, 576, 585, 594][i]);
    if (!i) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 570, 576)) + ")";
  });
}

// Intro at 0–8 s. These are editorial excerpts, separate from the live seller form.
const sendIcon = path("M12 20V4m-7 7 7-7 7 7", 61).replace("1.9", "2.4");
const micIcon = path("M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 11a7 7 0 0 0 14 0M12 18v4", 54).replace("1.9", "1.65");
const readIcon = path("M1 12l5 5L17 6M10 15l2 2L23 6", 45);
const threads = [
  ["А", "Клубника уже есть?", 33],
  ["М", "Ягоды привезли?", 84],
  ["К", "А клубника будет?", 135],
];
const response = "Клубника уже здесь!";
phone(
  "messenger",
  `<div class="chat">
<header><img src="assets/mark.png" alt=""><b>Личные чаты</b><span class="edit">${path("M11 4H6a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-6M9 15l4-1L22 5l-3-3-9 9-1 4Z", 25)}</span></header>
<nav><div>${path("M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2z", 26)}Контакты</div><div>${path("M2 10a9 7 0 1 1 5 6L3 18l1-4a7 7 0 0 1-2-4M11 19q3 2 6 1l4 2-1-4q4-3 1-7", 26)}Чаты</div><div>${path("M2 12a10 10 0 1 1 20 0 10 10 0 0 1-20 0m6 0a4 4 0 1 1 8 0 4 4 0 1 1-8 0", 26)}Настройки</div></nav></div>`,
);
const direct = document.createElement("div");
direct.id = "direct";
el("scene").appendChild(direct);
direct.appendChild(el("messenger"));
direct.insertAdjacentHTML(
  "beforeend",
  threads
    .map(
      ([initial, question], i) => `<div class="thread" id="thread${i}" style="top:${545 + i * 375}px">
 <div class="ask"><div class="contact">${initial}</div><div class="question">${question}</div></div>
 <div class="inputline empty">Сообщение<span class="send">${micIcon}</span></div>
 <div class="inputline draft">${response}<i></i><span class="send">${sendIcon}</span></div>
 <div class="reply">${response}<small>9:41 ${readIcon}</small></div>
 <div class="paste">Вставить</div></div>`,
    )
    .join(""),
);
const controls = threads.map((_, i) => {
  const q = (s) => el("thread" + i).querySelector(s);
  return { empty: q(".empty"), draft: q(".draft"), reply: q(".reply"), paste: q(".paste") };
});
const title = document.createElement("div");
title.id = "pivot";
title.innerHTML = "А если написать<br><em>один раз?</em>";
document.body.appendChild(title);
function intro(f) {
  const change = ease(f, 228, 240);
  const blur = ease(f, 168, 176);
  show("direct", f < 240);
  style("messenger", { transform: "scale(" + scale + ")" });
  style("direct", {
    filter: blur ? "blur(" + blur * 20 + "px) brightness(" + (1 - 0.5 * blur) + ")" : "none",
    transform: "translateY(" + change * -1945 + "px)",
  });
  const alpha = Math.min(clamp((f - 171) / 9), clamp((228 - f) / 6));
  style("pivot", { opacity: alpha, transform: "translateY(calc(-50% - " + 60 * clamp((f - 222) / 6) + "px))" });
  if (f >= 240) return;
  for (const [i, [, , at]] of threads.entries()) {
    const { empty, draft, reply, paste } = controls[i];
    const pasted = i === 0 || f >= at - 19;
    const sent = f >= at + 3;
    empty.style.display = !pasted ? "flex" : "none";
    draft.style.display = pasted && !sent ? "flex" : "none";
    reply.style.display = sent ? "flex" : "none";
    const pop = ease(f, at + 2, at + 9);
    reply.style.transform = "scale(" + (0.94 + 0.06 * pop) + ")";
    const pasteIn = clamp((f - at + 37) / 4);
    paste.style.opacity = i === 0 ? 0 : Math.min(pasteIn, clamp((at - 19 - f) / 3));
    paste.style.transform = "scale(" + (0.9 + 0.1 * pasteIn) + ")";
    draft.querySelector("i").style.opacity = +((at - f + 5) % 19 < 12);
    if (f >= at && f < at + 7.2) {
      const age = f - at;
      const d = 120 - 40 * clamp(age / 4.5);
      Object.assign(ring.style, {
        left: "882px",
        top: 545 + 375 * i + 248 + "px",
        width: d + "px",
        height: d + "px",
        opacity: 0.6 * clamp((7.2 - age) / 2.7),
      });
      direct.appendChild(ring);
    }
  }
  if (f >= 228) {
    show("seller", true);
    form(0);
    style("seller", { transform: "translateY(" + 1890 * (1 - change) + "px) scale(" + scale + ")" });
  }
}
function frame(f) {
  const n = f - 240;
  ring.remove();
  if (f < 240) {
    show("scene", true);
    show("seller", false);
    show("buyer", false);
    style("pa", { opacity: 0 });
    style("end", { opacity: 0 });
    backdrop(f, false);
  } else broadcast(n);
  intro(f);
}
function backdrop(f, end) {
  const phase = 50 + 3.6 * Math.sin((Math.PI * f) / 180);
  style("ground", {
    background: end ? "linear-gradient(#ff004d,#ff7a1a)" : "linear-gradient(#8ea2ff,#bb9fff " + phase + "%,#e79bff)",
  });
}
