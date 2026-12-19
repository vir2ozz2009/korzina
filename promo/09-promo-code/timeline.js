// All cues use absolute frame numbers at 30 fps.
const seq = (name, count) => Array.from({ length: count }, (_, i) => name + i);
const shots = {
  seller: [
    "sList",
    "sForm",
    "sName",
    "sAmount",
    "sFirst",
    "sDone",
    "sRate",
    "sWho",
    "sWho1",
    "sWho2",
    "sWhen",
    "sWhen1",
    "sSummary",
    "sActive",
    "demoCart",
    "msg0",
    "msg4",
    "msgConfirm",
    ...seq("sCode", 6),
    ...seq("sMin", 5),
  ],
  buyer: seq("cart", 7),
};
for (const [id, images] of Object.entries(shots)) {
  phone(
    id,
    '<div class="view">' +
      images.map((s) => '<img id="' + s + '" alt="" src="assets/' + s + '.webp">').join("") +
      '<div class="pad"></div><i class="caret"></i>' +
      '<div class="amount"><s>1 870 ₽</s><b><em>1 870 ₽</em><em>1 683 ₽</em></b></div></div>',
  );
}

phone("channel", el("telegram").innerHTML);
sel(".back").innerHTML = path("M15 4l-8 8 8 8", 28).replace("1.9", "2.5");
sel(".actions").insertAdjacentHTML("beforeend", path("M7 17 18 6M7 6h11v11", 15));
sel(".composer i").innerHTML = path("M8 12l7-7q5-3 6 1q1 2-2 5l-8 8q-6 6-9 0q-2-4 2-8l9-9M7 15l9-9");
sel(".composer i:last-child").innerHTML = path("M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 10a7 7 0 0 0 14 0M12 17v5");
const checkmark = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const plane = path("M21 3 3 11l7 2 3 7 8-17ZM10 13l5-5", 50);
function rect(id) {
  return sel("#" + id + " .view").getBoundingClientRect();
}
function local(id, x, y) {
  const r = rect(id);
  return [r.left + (x * r.width) / 390, r.top + (y * r.width) / 390];
}
const taps = [
  [137, "seller", 319, 182],
  [158, "seller", 284, 178],
  [200, "seller", 145, 178],
  [231, "seller", 113, 654],
  [264, "seller", 80, 566],
  [332, "seller", 284, 691],
  [354, "seller", 43, 495],
  [367, "seller", 40, 562],
  [420, "seller", 64, 596],
  [441, "seller", 284, 658],
  [517, "seller", 195, 732],
  [586, "seller", 195, 726],
  [694, "seller", 25, 119],
  [777, "seller", 195, 558],
  [870, "seller", 195, 435],
  [893, "seller", 113, 372],
  [954, "seller", 195, 720],
  [990, "seller", 276.5, 429.5],
  [1137, "buyer", 91, 463],
  [1168, "buyer", 313, 463],
];
function touches(n) {
  ring.remove();
  const k = taps.find(([f]) => n >= f && n < f + 7.2);
  if (!k) return;
  const [at, id, x, y] = k;
  const [left, top] = local(id, x, y),
    age = n - at;
  const d = 120 - 40 * clamp(age / 4.5);
  Object.assign(ring.style, {
    left: left + "px",
    top: top + "px",
    width: d + "px",
    height: d + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  el("scene").appendChild(ring);
}
function init(id) {
  for (const im of shots[id]) show(im, false);
  for (const node of el(id).querySelectorAll(".caret,.pad,.amount")) node.style.display = "none";
}
function draw(id, z = 0, dx = 0, dy = 0, clip = "none", opacity = 1) {
  style(id, {
    display: "block",
    zIndex: z,
    transform: "translate(" + dx + "px," + dy + "px)",
    clipPath: clip,
    opacity,
  });
}
function caret(id, x, y, h = 19) {
  Object.assign(sel("#" + id + " .caret").style, {
    display: "block",
    left: x + "px",
    top: y + "px",
    height: h + "px",
  });
}
function extension(id, y, color = "white") {
  Object.assign(sel("#" + id + " .pad").style, {
    display: "block",
    background: color,
    transform: "translateY(" + y + "px)",
  });
}
function count(n, start, num) {
  return Math.min(num, Math.max(0, 1 + Math.floor((n - start) / 2.5)));
}
function cartShot(n) {
  const id = "buyer";
  init(id);
  const elapsed = n - 1137,
    k = count(elapsed, 5, 5),
    applied = n >= 1172;
  draw("cart" + (applied ? 6 : k));
  if (n >= 1138 && n < 1168) caret(id, [38, 49, 58, 69, 80, 92][k], 463, 17);
  if (!applied) return;
  const p = ease(n, 1172, 1184);
  const amount = sel("#buyer .amount");
  Object.assign(amount.style, { display: "flex", top: "653px" });
  const old = amount.querySelector("s");
  old.style.setProperty("--strike", clamp((n - 1172) / 8));
  old.style.opacity = clamp((n - 1172) / 4);
  old.style.transform = "translateX(" + 20 * (1 - p) + "px)";
  const [a, b] = amount.querySelectorAll("em");
  a.style.transform = "translateY(" + -26 * p + "px)";
  b.style.transform = "translateY(" + 26 * (1 - p) + "px)";
}
function sheet(which, y, n, inAt, outAt) {
  const pos = (790 - y) * (1 - ease(n, inAt, inAt + 12) + ease(n, outAt, outAt + 12));
  draw(which, 3, 0, pos, "inset(" + y + "px 0 0 0 round 23px 23px 0 0)");
  extension("seller", pos);
  return pos;
}
function sellerShot(n) {
  init("seller");
  show("writing", false);
  show("summaryShade", false);
  const glass = sel("#seller .glass");
  glass.style.background = "linear-gradient(white 121px,#f3f3f3 121px)";
  if (n < 151) draw("sList", 0, 0, 0, "inset(0 0 9px 0)");
  if (n >= 140 && n < 532) {
    // Keep the editable sentence on screen as each condition is added.
    const base = n < 186 ? "sForm" : n < 306 ? "sName" : n < 381 ? "sAmount" : n < 463 ? "sFirst" : "sDone";
    draw(base, 1, 390 * (1 - ease(n, 140, 150.5)), 0, "inset(0 0 11px 0)");
  }
  if (n >= 161 && n < 198) {
    const k = count(n, 170, 5);
    const y = sheet("sCode" + k, 483, n, 161, 186);
    if (n >= 169 && n < 186) caret("seller", [36, 46.56, 56.23, 68.03, 79.95, 91.59][k] + 0.6, 598 + y, 20);
  }
  if (n >= 203 && n < 257) sheet("sRate", 379, n, 203, 245);
  if (n >= 267 && n < 318) {
    const k = count(n, 280, 4);
    const y = sheet("sMin" + k, 455, n, 267, 306);
    if (n >= 278 && n < 299) caret("seller", [178.59, 220.27, 232.26, 245.62, 259.1][k] + 1, 584 + y, 41);
  }
  if (n >= 335 && n < 393) {
    const key = n < 357 ? "sWho" : n < 371 ? "sWho1" : "sWho2";
    const shift = sheet(key, n < 357 ? 276 : 191, n, 335, 381);
    if (n >= 369 && n < 379) caret("seller", 46, 562 + shift, 18);
  }
  if (n >= 423 && n < 475) sheet(n < 444 ? "sWhen" : "sWhen1", 475, n, 423, 463);
  if (n < 520) return;
  if (n < 532) {
    sheet("sSummary", 168, n, 520, 780);
    return;
  }
  // The example is opened from the summary. Back reveals the same summary.
  if (n < 780) {
    draw("sSummary", 3);
    extension("seller", 0);
    glass.style.background = "linear-gradient(#aaa 121px,#a2a2a2 121px)";
    if (n >= 589 && n < 708) {
      const open = ease(n, 589, 599.5) - ease(n, 697, 707.5);
      draw("demoCart", 4, 390 * (1 - open));
      if (open > 0.5) {
        extension("seller", 0, "#f3f3f3");
        glass.style.background = "#f3f3f3";
      }
    }
    return;
  }
  // Publish only on the separate tap, then reveal the active code.
  if (n >= 873) {
    const slide = 390 * (1 - ease(n, 873, 884));
    if (n < 884) draw("sActive");
    // The original form expands to three lines as the message is typed.
    if (n < 896) draw("msg0", 2, slide);
    else {
      draw("msg4", 2);
      if (n < 927) {
        const typed = Math.floor(89 * clamp((n - 896) / 31));
        const field = el("writing");
        field.textContent = messageText.slice(0, typed);
        field.dataset.length = String(typed);
        show("writing", true);
      }
    }
    if (n >= 957) {
      const a = ease(n, 957, 964);
      draw("msgConfirm", 3, 0, 0, "none", a);
      glass.style.background =
        "linear-gradient(rgb(" +
        Math.round(255 - a * 86) +
        " " +
        Math.round(255 - a * 86) +
        " " +
        Math.round(255 - a * 86) +
        ") 121px,#a2a2a2 121px)";
      extension("seller", 0, "#a2a2a2");
    }
    return;
  }
  draw("sActive");
  if (n < 792) {
    const p = ease(n, 780, 792);
    const shade = Math.round(169 + 86 * p);
    glass.style.background = "linear-gradient(rgb(" + shade + " " + shade + " " + shade + ") 121px,#f3f3f3 121px)";
    draw("summaryShade", 2, 0, 0, "inset(0 0 599px 0)", 1 - p);
    sheet("sSummary", 168, n, 520, 780);
  }
}
const upper = el("sSummary").cloneNode();
upper.id = "summaryShade";
sel("#seller .view").append(upper);
const messageText = sel(".message span").textContent.replace(/[  ]/g, " ");
sel("#seller .view").insertAdjacentHTML("beforeend", '<div id="writing"></div>');
const single = 1500 / 870;
function place(id, y, s = single) {
  style(id, { transform: "translateY(" + y + "px) scale(" + s + ")" });
}
function camera(n) {
  const seller = n >= 110 && n < 1012,
    channel = n >= 1000 && n < 1128,
    buyer = n < 122 || n >= 1116;
  for (const [id, visible] of Object.entries({ seller, channel, buyer })) show(id, visible);
  const a = ease(n, 110, 122),
    b = ease(n, 1000, 1012),
    c = ease(n, 1116, 1128);
  if (seller) {
    sellerShot(n);
    const zoom = ease(n, 610, 625) - ease(n, 671, 686);
    const write = ease(n, 886, 900) - ease(n, 927, 942);
    const confirm = ease(n, 958, 970) - ease(n, 992, 1003);
    place(
      "seller",
      1960 * (1 - a - b) - 692 * zoom - 30 * write - 55 * confirm,
      single * (1 + 0.6 * zoom + 0.41 * write + 0.42 * confirm),
    );
  }
  if (channel) {
    const message = ease(n, 1014, 1024),
      zoom = ease(n, 1028, 1043) - ease(n, 1096, 1111);
    place("channel", 1960 * (1 - b - c) - 414 * zoom, single * (1 + 0.47 * zoom));
    style("note", {
      opacity: message,
      transform: "translateY(" + 48 * (1 - message) + "px) scale(" + (0.92 + 0.08 * message) + ")",
    });
    sel(".message mark").style.setProperty("--mark", 100 * ease(n, 1033, 1042) + "%");
  }
  if (buyer) {
    if (n < 122) {
      cartShot(1200);
      place("buyer", -1960 * a, single);
      style("buyer", { filter: "blur(13px) brightness(.47)" });
    } else {
      cartShot(n);
      const zoom = ease(n, 1130, 1145) - ease(n, 1255, 1270);
      place("buyer", 1960 * (1 - c) - 640 * zoom, single * (1 + 0.55 * zoom));
      style("buyer", { filter: "none" });
    }
  }
}
// A single callout stays beside the form. The question and example change together.
const choices = [
  [145, "Вы создаёте промокод", "ВЕСНА"],
  [200, "Какую скидку дать?", "10%"],
  [263, "От какой суммы?", "От 1 500 ₽"],
  [329, "С какого заказа?", "Со второго"],
  [417, "До какого числа?", "До 31 марта"],
];
const details = el("terms");
const lines = choices.map(([, question, answer]) => {
  const row = document.createElement("div");
  row.className = "choice";
  row.innerHTML = "<span>" + question + "</span><strong>" + answer + "</strong>";
  details.appendChild(row);
  return row;
});
sel("#terms .ok").innerHTML = checkmark;
const eye = path("M2 12s3.4-7 10-7 10 7 10 7-3.4 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z", 51);
const shade = document.createElement("div");
shade.className = "shade";
sel("#seller .glass").append(shade);
const steps = [
  [532, 589, 697, "Есть предпросмотр", "до публикации", 726],
  [600, 690, 495, "Предпросмотр корзины", "Скидка 187 ₽"],
  [708, 780, 533, "Всё верно?", "Нажмите «Опубликовать»", 558],
  [804, 873, 405, "Вы можете разослать", "промокод в Telegram", 435],
  [1024, 1114, 0, "Покупатель получает", "сообщение от бота"],
  [1174, 1263, 435, "Промокод применён", "Скидка 187 ₽ (10%)"],
];
function previewGuide(n) {
  const i = steps.findIndex(([start, stop]) => n >= start && n < stop);
  show("guide", i >= 0);
  show("highlight", false);
  show("cartApplied", false);
  shade.style.display = "none";
  if (n >= 683 && n < 698) {
    const a = Math.min(clamp((n - 683) / 6), clamp((698 - n) / 5));
    const [x, y] = local("seller", 25, 119);
    style("highlight", {
      display: "block",
      left: x - 36 + "px",
      top: y - 36 + "px",
      width: "72px",
      height: "72px",
      opacity: a,
      transform: "scale(" + (1 + 0.19 * (1 - a)) + ")",
    });
  }
  if (i < 0) return;
  const [start, stop, tip, question, answer, target] = steps[i];
  const guide = el("guide");
  if (guide.dataset.step !== String(i)) {
    guide.dataset.step = String(i);
    sel("#guide .ok").innerHTML = i < 2 ? eye : i === 3 || i === 4 ? plane : checkmark;
    sel("#guide span").textContent = question;
    sel("#guide strong").textContent = answer;
  }
  const a = clamp((n - start) / 7.5);
  const opacity = Math.min(a, clamp((stop - n) / 6));
  const [x, y] =
    i === 4 ? [540, el("note").getBoundingClientRect().top] : local(i === 5 ? "buyer" : "seller", 195, tip);
  if (i === 5) {
    const [l, t] = local("buyer", 22, 437);
    const [r, b] = local("buyer", 369, 496);
    style("cartApplied", {
      display: "block",
      opacity,
      left: l + "px",
      top: t + "px",
      width: r - l + "px",
      height: b - t + "px",
      transform: "scale(" + (1 + 0.045 * (1 - a)) + ")",
    });
    sel("#guide .ok").style.background = "#07965b";
  } else sel("#guide .ok").style.background = "";
  style("guide", {
    display: "flex",
    left: x - guide.offsetWidth / 2 + "px",
    top: y - 28 - guide.offsetHeight + "px",
    opacity,
    transform: "scale(" + (0.92 + 0.08 * a) + ")",
  });
  if (!target) return;
  // Dim competing controls while the viewer locates the indicated action.
  shade.style.display = "block";
  shade.style.opacity = opacity;
  shade.style.clipPath =
    "path(evenodd, 'M0 0H390V844H0Z M42 " + (target + 27) + "h306a27 27 0 0 1 0 54H42a27 27 0 0 1 0-54Z')";
  const [left, top] = local("seller", 15, target - 27);
  const [right, bottom] = local("seller", 375, target + 27);
  style("highlight", {
    display: "block",
    left: left + "px",
    top: top + "px",
    width: right - left + "px",
    height: bottom - top + "px",
    opacity,
    transform: "scale(" + (1 + 0.03 * (1 - a)) + ")",
  });
}
function captions(n) {
  previewGuide(n);
  const on = n >= 145 && n < 486;
  show("terms", on);
  if (on) {
    const [x, y] = local("seller", 195, 139);
    const a = clamp((n - 145) / 7.5);
    style("terms", {
      display: "flex",
      left: x - details.offsetWidth / 2 + "px",
      top: y - 28 - details.offsetHeight + "px",
      opacity: Math.min(a, clamp((486 - n) / 6)),
      transform: "scale(" + (0.92 + 0.08 * a) + ")",
    });
    lines.forEach((row, i) => {
      const start = choices[i][0],
        stop = choices[i + 1]?.[0] ?? 486;
      row.style.opacity = Math.min(i === 0 ? 1 : clamp((n - start) / 4), i === 4 ? 1 : clamp((stop - n) / 4));
    });
  }
  // Keep the form and tap outlines distinct from the editorial captions.
  const focus = [
    [122, 141, 274, 161, 364, 204],
    [933, 958, 9, 694, 381, 747],
    [966, 995, 196, 405, 357, 455],
    [1154, 1172, 260, 439, 366, 487],
  ].find(([start, stop]) => n >= start && n < stop);
  if (focus) {
    const [start, stop, l, t, r, b] = focus;
    const id = n < 1100 ? "seller" : "buyer";
    const [x, y] = local(id, l, t);
    const [right, bottom] = local(id, r, b);
    const k = clamp((n - start) / 5);
    style("highlight", {
      display: "block",
      left: x + "px",
      top: y + "px",
      width: right - x + "px",
      height: bottom - y + "px",
      opacity: Math.min(k, clamp((stop - n) / 5)),
      transform: "scale(" + (1.07 - 0.07 * k) + ")",
    });
  }
}
function frame(n) {
  const end = n >= 1272;
  const phase = 50 + 5 * Math.sin((Math.PI * n) / 180);
  style("ground", {
    background: end
      ? "linear-gradient(#ff004d,#ff7a1a)"
      : "linear-gradient(#8ea2ff,#bb9fff " + phase + "%,#e79bff)",
  });
  show("scene", !end);
  if (!end) {
    camera(n);
    touches(n);
    captions(n);
  } else {
    ring.remove();
    show("terms", false);
    previewGuide(n);
  }
  const fade = clamp((110 - n) / 8);
  style("title", { opacity: fade, transform: "translateY(" + -76 * ease(n, 102, 110) + "px)" });
  style("pitch", {
    transform: "translateY(" + 37 * (1 - ease(n, 0, 11)) + "px)",
    opacity: 0.6 + 0.4 * ease(n, 0, 11),
  });
  const slide = ease(n, 14, 27);
  style("coupon", {
    opacity: slide,
    transform: "translateY(" + 60 * (1 - slide) + "px) scale(" + (0.89 + 0.11 * slide) + ")",
  });
  style("end", { opacity: +end });
  [...el("end").children].forEach((node, i) => {
    node.style.opacity = +(n >= [1272, 1278, 1287, 1296][i]);
    if (i === 0) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 1272, 1278)) + ")";
  });
}
