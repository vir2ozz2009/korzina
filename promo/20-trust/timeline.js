// All timecodes are integer frames at 30 fps. Positions refer to the 390 × 768 capture.
const picture = (id) => '<img id="' + id + '" alt="" src="assets/' + id + '.webp">';
phone(
  "device",
  '<div id="viewport">' + picture("catalog") + '<div id="lit"></div>' +
  '<div id="badge"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-star" aria-hidden="true"><path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"></path></svg>4,8</div>' +
  '<section id="product">' + ["bread", "top", "bar"].map(picture).join("") + "</section>" +
  '<div id="shade"></div>' + picture("comments") +
  '<section id="purchase">' + picture("sent") + '<div id="fadeOrder"></div>' +
  '<div id="editor">' + picture("order") + picture("rated") + picture("typed") +
  '<div id="remainder"></div><div id="caret"></div></div></section>' +
  '<section id="moderation">' + ["settingsOn", "disable", "settingsOff", "enable"].map(picture).join("") +
  '<div id="switch"><div id="thumb"></div></div><div id="focusSwitch"></div><div id="savedFlag"></div>' +
  '<div id="fadeSettings"></div>' + ["sheet","visible","hidden"].map(picture).join("") + "</section></div>",
);
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const taps = [
  [156, 99, 246], [219, 332.6, 430],         // product and full review list
  [354, 260, 513], [384, 112, 602], [462, 195, 706], // rating, text, send
  [591, 195, 618], [685, 348, 421],          // hide just this comment and close
  [748, 348, 122], [778, 195, 290],          // disable all and save
  [829, 328, 122], [855, 195, 290],          // enable all and save
];
function pointer(n) {
  const tap = taps.find(([start]) => n >= start && n < start + 7.2);
  if (!tap) {
    ring.remove();
    return;
  }
  const [start, x, y] = tap, age = n - start;
  const factor = el("viewport").getBoundingClientRect().width / 390;
  const diameter = (120 - 40 * clamp(age / 4.5)) / factor;
  Object.assign(ring.style, {
    left: x + "px",
    top: 54 + y + "px",
    borderWidth: 6 * scale / factor + "px",
    width: diameter + "px",
    height: diameter + "px",
    opacity: .6 * clamp((7.2 - age) / 2.7),
  });
  sel(".glass").append(ring);
}
function camera(n) {
  const zoom = (start, end) => ease(n, start, start + 15) - ease(n, end - 15, end);
  const rating = zoom(6, 147), list = zoom(235, 328), stars = zoom(372, 531), comment = zoom(567, 680), settings = zoom(701, 895);
  const scaleNow = scale * (1 + .6 * (rating + list + stars + comment + settings));
  const x = 342 * rating + 12 * stars;
  const shift = ease(n, 465, 482);
  let y = -32 * rating - 485 * list - (500 - 285 * shift) * stars - 555 * comment + 357 * settings;
  for (const start of [330, 540]) {
    const t = n - start;
    if (t >= 0 && t < 24) y += t < 12 ? -1880 * ease(t, 0, 12) : 1710 * (1 - ease(t, 12, 24));
  }
  style("device", { transform: "translate(" + x + "px," + y + "px) scale(" + scaleNow + ")" });
}
// Text widths in CSS pixels measured inside the focused review field.
const copy = "Очень вкусный хлеб!";
const widths = [0, 12.30, 21.79, 31.25, 41.02, 50.29, 54.31, 63.48, 72.59, 82.09, 91.12, 100.88,
  113.41, 123.21, 127.23, 136.33, 145.84, 155.31, 164.98, 170.12];
function edit(n) {
  const count = Math.max(0, Math.min(copy.length, 1 + Math.floor((n - 390) * 12 / 30)));
  const x = 36 + widths[count];
  const closing = ease(n, 465, 477);
  show("typed", n >= 387 && n < 477);
  style("remainder", {
    left: x + "px",
    display: n >= 387 && count < copy.length ? "block" : "none",
  });
  style("caret", {
    left: x + "px",
    display: n >= 387 && n < 462 && (n - 387) % 24 < 15 ? "block" : "none",
  });
  style("editor", {
    display: n < 477 ? "block" : "none",
    transform: "translateY(" + 401 * closing + "px)",
    clipPath: n >= 465 ? "inset(368px 0 0 round 24px 24px 0 0)" : "none",
  });
  style("fadeOrder", { opacity: 1 - closing });
  return closing;
}

function spotlight(n) {
  const a = ease(n, 9, 25) - ease(n, 129, 144);
  const pulse = ease(n, 19, 26) - ease(n, 26, 34);
  style("lit", { opacity: .235 * a, display: a ? "block" : "none" });
  style("badge", {
    display: a ? "flex" : "none", opacity: Math.min(1, a * 6),
    transform: "translate(" + (18 * a) + "px," + (-6 * a) + "px) scale(" + (1 + 1.1 * a + .14 * pulse) + ")",
  });
}
function seller(n) {
  const slide = ease(n, 688, 700);
  show("moderation", n >= 552);
  show("visible", n < 594);
  show("hidden", n >= 594 && n < 688);
  style("sheet", { display: n >= 688 && n < 700 ? "block" : "none", transform: "translateY(" + 420 * slide + "px)" });
  style("fadeSettings", { opacity: 1 - slide });
  show("disable", n >= 751 && n < 781);
  show("settingsOff", n >= 781 && n < 832);
  show("enable", n >= 832 && n < 858);
  // Track and thumb positions match the 48 × 28 product Switch.
  const active = 1 - ease(n, 751, 756) + ease(n, 832, 837);
  const moving = active > 0 && active < 1;
  style("switch", {display: moving || n === 751 || n === 832 ? "block" : "none",
    background: n >= 751 && n < 832 ? "#f1f1f1" : "#ff335f"});
  style("thumb", {transform: "translateX(" + 20 * active + "px)"});
  const halo = ease(n, 708, 718) - ease(n, 867, 877);
  style("savedFlag", {opacity: ease(n, 782, 790) - ease(n, 821, 829)});
  style("focusSwitch", {opacity: halo, color: n>=751 && n<832 ? "#6b6c77" : "#ff335f", transform: "scale(" + (1 + .12 * (1 - halo)) + ")"});
  return slide;
}
function contents(n) {
  const first = n < 342, second = n >= 342 && n < 552;
  show("catalog", n < 170);
  spotlight(n);
  show("product", first && n >= 159);
  style("product", { transform: "translateX(" + 390 * (1 - ease(n, 159, 169.5)) + "px)" });
  const scroll = 206 * (.5 - .5 * Math.cos(Math.PI * clamp((n - 180) / 32)));
  style("bread", { transform: "translateY(" + -scroll + "px)" });
  const lift = first ? ease(n, 222, 234) : 0;
  style("shade", { opacity: lift });
  style("comments", { display: lift ? "block" : "none", transform: "translateY(" + (1 - lift) * 480 + "px)" });
  show("purchase", second);
  const edge = 28 + 248 * clamp((n - 357) / 9);
  style("rated", {
    display: n >= 357 ? "block" : "none",
    clipPath: n >= 366 ? "none" : "inset(489px " + (390 - edge) + "px 231px 0)",
  });
  const slide = seller(n);
  const closed = second ? edit(n) : slide;
  const dim = first ? lift : 1 - closed;
  const grey = 243 - Math.round(74 * dim) + Math.round(second ? 12 * closed : 0);
  const base = 243 + Math.round(12 * (first ? lift : second ? 1 : 1 - slide));
  sel(".glass").style.background = "linear-gradient(rgb(" + grey + " " + grey + " " + grey + ") 50%,rgb(" +
    [base, base, base].join(" ") + ") 50%)";
  pointer(n);
}
const prompts = [
  [21, 129, "Покупатели видят<br><b>рейтинг и отзывы</b>", 704, "badge"],
  [598, 665, "Вы решаете, показывать ли отзывы", 976, "comment"],
  [716, 867, "Рейтинг и отзывы можно<br><b>включить или отключить</b>", 968, "focusSwitch"],
];
function hint(n) {
  const item = prompts.find(([a,b]) => n >= a && n < b);
  if (!item) return show("pa", false);
  const [start, finish, words, width, target] = item;
  const below = target === "comment";
  const anchor = el(below ? "viewport" : target).getBoundingClientRect();
  const x = anchor.left + anchor.width / 2;
  const left = below ? 540 - width/2 : Math.max(56,Math.min(1024-width, x-width/2));
  const opacity = Math.min(clamp((n-start)/7.5), clamp((finish-n)/6));
  const label = el("pa");
  if (sel("#pa span").innerHTML !== words) sel("#pa span").innerHTML = words;
  label.className = below ? "below" : target === "focusSwitch" ? "control" : "";
  label.style.setProperty("--tip", x-left+"px");
  style("pa", {
    display: "flex", width:width+"px", left:left+"px", opacity,
    top: (below ? anchor.top+640*anchor.height/768+30 : anchor.top-39) + "px",
    transform: (below ? "" : "translateY(-100%) ") + "scale(" + (.92+.08*clamp((n-start)/7.5)) + ")",
  });
}
function frame(n) {
  const end = n >= 900;
  const phase = 50 + 3.6 * Math.sin(Math.PI * n / 180);
  style("ground", { background: end ? "linear-gradient(#ff004d,#ff7a1a)" :
    "linear-gradient(#8ea2ff,#bb9fff " + phase + "%,#e79bff)" });
  show("scene", !end);
  if (!end) {
    camera(n);
    contents(n);
  } else {
    ring.remove();
  }
  hint(n);
  style("end", { opacity: +end });
  [...el("end").children].forEach((child, i) => {
    child.style.opacity = +(n >= [900,906,915,924][i]);
    if (!i) child.style.transform = "scale(" + (.8 + .2 * ease(n, 900, 906)) + ")";
  });
}
