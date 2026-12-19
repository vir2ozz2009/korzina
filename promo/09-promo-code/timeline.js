// Times are absolute, at 30 fps including the 36-frame opening question.
const seq = (name, count) => Array.from({ length: count }, (_, i) => name + i);
const shots = {
  intro: seq("cart", 7),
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
    "sWhen",
    "sWhen1",
    "sSummary",
    "sActive",
    "demoCart",
    ...seq("sCode", 6),
    ...seq("sMin", 5),
  ],
  publish: ["tActive"],
  buyer: seq("tall", 7),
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
for (const id of ["publish", "buyer"]) el(id).classList.add("pair");
phone("channel", el("telegram").innerHTML);
sel(".back").innerHTML = path("M15 4l-8 8 8 8", 28).replace("1.9", "2.5");
sel(".bar i").innerHTML = path("M20 11a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM17.5 17l5 5", 22);
sel("#pa .ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
function rect(id) {
  return sel("#" + id + " .view").getBoundingClientRect();
}
function local(id, x, y) {
  const r = rect(id);
  return [r.left + (x * r.width) / 390, r.top + (y * r.width) / 390];
}
const taps = [
  [123, "seller", 319, 182],
  [144, "seller", 284, 178],
  [186, "seller", 145, 178],
  [217, "seller", 113, 654],
  [250, "seller", 80, 566],
  [318, "seller", 284, 691],
  [340, "seller", 43, 433],
  [384, "seller", 64, 600],
  [405, "seller", 284, 658],
  [481, "seller", 195, 732],
  [550, "seller", 195, 726],
  [658, "seller", 25, 119],
  [741, "seller", 195, 558],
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
function cartShot(n, dual) {
  const id = dual ? "buyer" : "intro";
  init(id);
  const elapsed = n - (dual ? 810 : 42),
    k = count(elapsed, 2, 5);
  const applied = elapsed >= 24;
  const screen = (dual ? "tall" : "cart") + (applied ? 6 : k);
  draw(screen);
  // Submit from the input field, following the form's native Enter path.
  if (!applied && ((elapsed >= 0 && elapsed <= 16) || (elapsed < 0 && (elapsed + 63) % 25 < 13))) {
    const x = (dual ? [39, 50, 60, 71, 83, 94] : [38, 49, 58, 69, 80, 92])[k];
    caret(id, x, dual ? 564.37 : 463, 17);
  }
  if (!applied) return;
  const p = ease(elapsed, 24, 36);
  const amount = sel("#" + id + " .amount");
  Object.assign(amount.style, { display: "flex", top: (dual ? 759 : 653) + "px" });
  const old = amount.querySelector("s");
  old.style.setProperty("--strike", clamp((elapsed - 24) / 8));
  old.style.opacity = clamp((elapsed - 24) / 4);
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
  show("summaryShade", false);
  const glass = sel("#seller .glass");
  glass.style.background = "linear-gradient(white 121px,#f3f3f3 121px)";
  if (n < 137) draw("sList", 0, 0, 0, "inset(0 0 9px 0)");
  if (n >= 126 && n < 496) {
    // Keep the editable sentence on screen as each condition is added.
    const base = n < 172 ? "sForm" : n < 292 ? "sName" : n < 359 ? "sAmount" : n < 427 ? "sFirst" : "sDone";
    draw(base, 1, 390 * (1 - ease(n, 126, 136.5)), 0, "inset(0 0 11px 0)");
  }
  if (n >= 147 && n < 184) {
    const k = count(n, 156, 5);
    const y = sheet("sCode" + k, 483, n, 147, 172);
    if (n >= 155 && n < 172) caret("seller", [36, 46.56, 56.23, 68.03, 79.95, 91.59][k] + 0.6, 598 + y, 20);
  }
  if (n >= 189 && n < 243) sheet("sRate", 379, n, 189, 231);
  if (n >= 253 && n < 304) {
    const k = count(n, 266, 4);
    const y = sheet("sMin" + k, 455, n, 253, 292);
    if (n >= 264 && n < 285) caret("seller", [178.59, 220.27, 232.26, 245.62, 259.1][k] + 1, 584 + y, 41);
  }
  if (n >= 321 && n < 371) sheet(n < 343 ? "sWho" : "sWho1", 276, n, 321, 359);
  if (n >= 387 && n < 439) sheet(n < 408 ? "sWhen" : "sWhen1", 475, n, 387, 427);
  if (n < 484) return;
  if (n < 496) {
    sheet("sSummary", 168, n, 484, 744);
    return;
  }
  // The example is opened from the summary. Back reveals the same summary.
  if (n < 744) {
    draw("sSummary", 3);
    extension("seller", 0);
    glass.style.background = "linear-gradient(#aaa 121px,#a2a2a2 121px)";
    if (n >= 553 && n < 672) {
      const open = ease(n, 553, 563.5) - ease(n, 661, 671.5);
      draw("demoCart", 4, 390 * (1 - open));
      if (open > 0.5) {
        extension("seller", 0, "#f3f3f3");
        glass.style.background = "#f3f3f3";
      }
    }
    return;
  }
  // Publish only on the separate tap, then reveal the active code.
  draw("sActive");
  if (n < 756) {
    const p = ease(n, 744, 756);
    const shade = Math.round(169 + 86 * p);
    glass.style.background = "linear-gradient(rgb(" + shade + " " + shade + " " + shade + ") 121px,#f3f3f3 121px)";
    draw("summaryShade", 2, 0, 0, "inset(0 0 599px 0)", 1 - p);
    sheet("sSummary", 168, n, 484, 744);
  }
}
const upper = el("sSummary").cloneNode();
upper.id = "summaryShade";
sel("#seller .view").append(upper);
function activate() {
  init("publish");
  draw("tActive");
  sel("#publish .glass").style.background = "linear-gradient(white 121px,#f3f3f3 121px)";
}
const single = 1500 / 870,
  pair = 1180 / 976,
  shift = 20 + 208 * pair;
function place(id, x, y, s) {
  style(id, { transform: "translate(" + x + "px," + y + "px) scale(" + s + ")" });
}
function camera(n) {
  const dolly = (from, to) => ease(n, from, from + 15) - ease(n, to - 15, to);
  const a = ease(n, 96, 108),
    b = ease(n, 768, 780),
    c = ease(n, 918, 930);
  const one = dolly(574, 650),
    two = dolly(846, 906);
  const intro = n < 108,
    seller = n >= 96 && n < 780,
    duo = n >= 768 && n < 930,
    post = n >= 918;
  for (const [id, on] of Object.entries({ intro, seller, publish: duo, buyer: duo, channel: post })) show(id, on);
  if (intro) {
    cartShot(n, false);
    place("intro", 0, -1960 * a, single);
  }
  if (seller) {
    sellerShot(n);
    place("seller", 0, 1960 * (1 - a - b) - 692 * one, single * (1 + 0.6 * one));
  }
  if (duo) {
    activate();
    cartShot(n, true);
    const travel = 1960 * (1 - b - c) - 462 * two;
    place("publish", -shift - (395 + 1.2 * shift) * two, travel, pair * (1 + 0.6 * two));
    place("buyer", shift - shift * two, travel, pair * (1 + 0.6 * two));
  }
  if (post) place("channel", 0, 1960 * (1 - c), single);
}
// A single callout stays beside the form. The question and example change together.
const choices = [
  [131, "Вы создаёте промокод", "ВЕСНА"],
  [186, "Какую скидку дать?", "10%"],
  [249, "От какой суммы?", "От 1 500 ₽"],
  [315, "Кому доступен код?", "Новым покупателям"],
  [381, "До какого числа?", "До 31 марта"],
];
const details = el("terms");
const lines = choices.map(([, question, answer]) => {
  const row = document.createElement("div");
  row.className = "choice";
  row.innerHTML = "<span>" + question + "</span><strong>" + answer + "</strong>";
  details.appendChild(row);
  return row;
});
sel("#terms .ok").innerHTML = sel("#pa .ok").innerHTML;
const eye = path("M2 12s3.4-7 10-7 10 7 10 7-3.4 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z", 51);
const shade = document.createElement("div");
shade.className = "shade";
sel("#seller .glass").append(shade);
const steps = [
  [496, 553, 697, "Сначала откройте", "предпросмотр", 726],
  [564, 654, 495, "Предпросмотр корзины", "Скидка 187 ₽"],
  [672, 744, 533, "Всё верно?", "Нажмите «Опубликовать»", 558],
];
function previewGuide(n) {
  const i = steps.findIndex(([start, stop]) => n >= start && n < stop);
  show("guide", i >= 0);
  show("highlight", false);
  shade.style.display = "none";
  if (n >= 647 && n < 662) {
    const a = Math.min(clamp((n - 647) / 6), clamp((662 - n) / 5));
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
    sel("#guide .ok").innerHTML = i === 2 ? sel("#pa .ok").innerHTML : eye;
    sel("#guide span").textContent = question;
    sel("#guide strong").textContent = answer;
  }
  const a = clamp((n - start) / 7.5);
  const opacity = Math.min(a, clamp((stop - n) / 6));
  const [x, y] = local("seller", 195, tip);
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
  const on = n >= 131 && n < 450;
  show("terms", on);
  if (on) {
    const [x, y] = local("seller", 195, 139);
    const a = clamp((n - 131) / 7.5);
    style("terms", {
      display: "flex",
      left: x - details.offsetWidth / 2 + "px",
      top: y - 28 - details.offsetHeight + "px",
      opacity: Math.min(a, clamp((450 - n) / 6)),
      transform: "scale(" + (0.92 + 0.08 * a) + ")",
    });
    lines.forEach((row, i) => {
      const start = choices[i][0],
        stop = choices[i + 1]?.[0] ?? 450;
      row.style.opacity = Math.min(i === 0 ? 1 : clamp((n - start) / 4), i === 4 ? 1 : clamp((stop - n) / 4));
    });
  }
  if (n < 846 || n >= 906) {
    style("pa", { opacity: 0 });
    return;
  }
  const [x, y] = local("buyer", 280, 785),
    entry = clamp((n - 846) / 7.5);
  const hint = el("pa");
  sel("#pa span").textContent = "Сразу на витрине";
  const w = hint.offsetWidth,
    left = Math.min(1036 - w, Math.max(44, local("buyer", 195, 0)[0] - 0.5 * w));
  hint.style.setProperty("--tip", x - left + "px");
  style("pa", {
    left: left + "px",
    top: y + 26 + "px",
    opacity: Math.min(entry, clamp((906 - n) / 6)),
    transform: "scale(" + (0.92 + 0.08 * entry) + ")",
  });
}
function frame(n) {
  const end = n >= 978,
    t = n / 30;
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
    style("pa", { opacity: 0 });
  }
  const focus = ease(t, 0.95, 1.2);
  style("intro", {
    filter: n < 36 ? "blur(" + 10 * (1 - focus) + "px) brightness(" + (0.55 + 0.45 * focus) + ")" : "none",
  });
  style("title", {
    opacity: Math.min(clamp((t - 0.12) / 0.3), clamp((1.1 - t) / 0.2)),
    transform: "translateY(calc(-50% - " + 60 * ease(t, 0.9, 1.1) + "px))",
  });
  style("end", { opacity: +end });
  [...el("end").children].forEach((node, i) => {
    node.style.opacity = +(n >= [978, 984, 993, 1002][i]);
    if (i === 0) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 978, 984)) + ")";
  });
}
