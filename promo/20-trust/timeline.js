// All timecodes are integer frames at 30 fps. Positions refer to the 390 × 768 capture.
const picture = (id) => '<img id="' + id + '" alt="" src="assets/' + id + '.webp">';
phone(
  "device",
  '<div id="viewport">' + picture("catalog") +
  '<section id="product">' + ["bread", "top", "bar"].map(picture).join("") + "</section>" +
  '<div id="shade"></div>' + picture("comments") +
  '<section id="purchase">' + picture("order") + picture("rated") + "</section>" +
  '<section id="moderation">' + picture("visible") + picture("hidden") + "</section></div>",
);
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
const taps = [
  [66, 99, 246],
  [129, 332.6, 430],
  [234, 260, 513],
  [366, 195, 618],
];
function pointer(n) {
  const tap = taps.find(([start]) => n >= start && n < start + 7.2);
  if (!tap) {
    ring.remove();
    return;
  }
  const [start, x, y] = tap, age = n - start;
  const diameter = (120 - 40 * clamp(age / 4.5)) / scale;
  Object.assign(ring.style, {
    left: x + "px",
    top: 54 + y + "px",
    width: diameter + "px",
    height: diameter + "px",
    opacity: .6 * clamp((7.2 - age) / 2.7),
  });
  sel(".glass").append(ring);
}
function camera(n) {
  const zoom = (start, end) => ease(n, start, start + 15) - ease(n, end - 15, end);
  const rating = zoom(9, 51), stars = zoom(252, 318), comment = zoom(378, 438);
  const scaleNow = scale * (1 + .6 * (rating + stars + comment));
  let x = 342 * rating + 12 * stars;
  let y = -32 * rating - 430 * stars - 555 * comment;
  for (const start of [210, 330]) {
    const t = n - start;
    if (t >= 0 && t < 24) y += t < 12 ? -1880 * ease(t, 0, 12) : 1710 * (1 - ease(t, 12, 24));
  }
  style("device", { transform: "translate(" + x + "px," + y + "px) scale(" + scaleNow + ")" });
}
function contents(n) {
  const first = n < 222, second = n >= 222 && n < 342;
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
  // Reveal the selected stars in order. The form is never submitted.
  const edge = 28 + 248 * clamp((n - 237) / 9);
  style("rated", {
    display: n >= 237 ? "block" : "none",
    clipPath: n >= 246 ? "none" : "inset(489px " + (390 - edge) + "px 231px 0)",
  });
  show("moderation", n >= 342);
  show("hidden", n >= 369);
  const dim = first ? lift : 1;
  const grey = 243 - Math.round(74 * dim);
  sel(".glass").style.background = "linear-gradient(rgb(" + grey + " " + grey + " " + grey + ") 50%,rgb(" +
    [1,1,1].map(() => 243 + Math.round(dim * 12)).join(" ") + ") 50%)";
  pointer(n);
}
function hint(n) {
  if (n < 378 || n >= 438) return show("pa", false);
  const view = el("viewport").getBoundingClientRect();
  const a = clamp((n - 378) / 7.5);
  style("pa", {
    display: "flex",
    width: Math.max(658, view.width * .942) + "px",
    top: view.top + view.height * 640 / 768 + 24 + "px",
    opacity: Math.min(a, clamp((438 - n) / 6)),
    transform: "translateX(-50%) scale(" + (.92 + .08 * a) + ")",
  });
}
function frame(n) {
  const end = n >= 450;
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
    child.style.opacity = +(n >= [450,456,465,474][i]);
    if (!i) child.style.transform = "scale(" + (.8 + .2 * ease(n, 450, 456)) + ")";
  });
}
