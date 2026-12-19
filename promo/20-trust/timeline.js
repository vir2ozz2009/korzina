// All timecodes are integer frames at 30 fps. Positions refer to the 390 × 768 capture.
const picture = (id) => '<img id="' + id + '" alt="" src="assets/' + id + '.webp">';
phone(
  "device",
  '<div id="viewport">' + picture("catalog") +
  '<section id="product">' + ["bread", "top", "bar"].map(picture).join("") + "</section>" +
  '<div id="shade"></div>' + picture("comments") +
  '<section id="purchase">' + picture("sent") + '<div id="fadeOrder"></div>' +
  '<div id="editor">' + picture("order") + picture("rated") + picture("typed") +
  '<div id="remainder"></div><div id="caret"></div></div></section>' +
  '<section id="moderation">' + picture("visible") + picture("hidden") + "</section></div>",
);
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const taps = [
  [66, 99, 246],
  [129, 332.6, 430],
  [234, 260, 513],
  [264, 112, 602],
  [342, 195, 706],
  [456, 195, 618],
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
  const rating = zoom(9, 51), stars = zoom(252, 411), comment = zoom(468, 528);
  const scaleNow = scale * (1 + .6 * (rating + stars + comment));
  let x = 342 * rating + 12 * stars;
  const shift = ease(n, 345, 362);
  let y = -32 * rating - (500 - 285 * shift) * stars - 555 * comment;
  for (const start of [210, 420]) {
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
  const count = Math.max(0, Math.min(copy.length, 1 + Math.floor((n - 270) * 12 / 30)));
  const x = 36 + widths[count];
  const closing = ease(n, 345, 357);
  show("typed", n >= 267 && n < 357);
  style("remainder", {
    left: x + "px",
    display: n >= 267 && count < copy.length ? "block" : "none",
  });
  style("caret", {
    left: x + "px",
    display: n >= 267 && n < 342 && (n - 267) % 24 < 15 ? "block" : "none",
  });
  style("editor", {
    display: n < 357 ? "block" : "none",
    transform: "translateY(" + 401 * closing + "px)",
    clipPath: n >= 345 ? "inset(368px 0 0 round 24px 24px 0 0)" : "none",
  });
  style("fadeOrder", { opacity: 1 - closing });
  return closing;
}
function contents(n) {
  const first = n < 222, second = n >= 222 && n < 432;
  show("catalog", first && n < 80);
  show("product", first && n >= 69);
  style("product", { transform: "translateX(" + 390 * (1 - ease(n, 69, 79.5)) + "px)" });
  // Keep header and add-to-cart bar fixed as the page scrolls. Only two comments fit the product preview.
  const scroll = 206 * (.5 - .5 * Math.cos(Math.PI * clamp((n - 90) / 32)));
  style("bread", { transform: "translateY(" + -scroll + "px)" });
  const lift = first ? ease(n, 132, 144) : 0;
  style("shade", { opacity: lift });
  style("comments", { display: lift ? "block" : "none", transform: "translateY(" + (1 - lift) * 480 + "px)" });
  show("purchase", second);
  // Fill five stars first. Type in the focused form, then submit and reveal the saved review.
  const edge = 28 + 248 * clamp((n - 237) / 9);
  style("rated", {
    display: n >= 237 ? "block" : "none",
    clipPath: n >= 246 ? "none" : "inset(489px " + (390 - edge) + "px 231px 0)",
  });
  const closed = second ? edit(n) : 0;
  show("moderation", n >= 432);
  show("hidden", n >= 459);
  const dim = first ? lift : 1 - closed;
  const grey = 243 - Math.round(74 * dim) + Math.round(12 * closed);
  sel(".glass").style.background = "linear-gradient(rgb(" + grey + " " + grey + " " + grey + ") 50%,rgb(" +
    [1,1,1].map(() => 243 + Math.round(dim * 12)).join(" ") + ") 50%)";
  pointer(n);
}
function hint(n) {
  if (n < 468 || n >= 528) return show("pa", false);
  const view = el("viewport").getBoundingClientRect();
  const a = clamp((n - 468) / 7.5);
  style("pa", {
    display: "flex",
    width: "1016px",
    top: view.top + view.height * 640 / 768 + 24 + "px",
    opacity: Math.min(a, clamp((528 - n) / 6)),
    transform: "translateX(-50%) scale(" + (.92 + .08 * a) + ")",
  });
}
function frame(n) {
  const end = n >= 540;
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
    child.style.opacity = +(n >= [540,546,555,564][i]);
    if (!i) child.style.transform = "scale(" + (.8 + .2 * ease(n, 540, 546)) + ")";
  });
}
