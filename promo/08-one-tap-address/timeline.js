const image = (name, id = name) => '<img class="screen" id="' + id + '" src="assets/' + name + '.webp" alt="">';
const row = (keys) => '<div class="row">' + keys + "</div>";
const key = (label, cls = "") => '<div class="key ' + cls + '">' + label + "</div>";
const letters = (s) => [...s].map((v) => key(v)).join("");
const globe = path(
  "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M3 12h18M5 7h14M5 17h14M12 3c-5 4 -5 14 0 18c5 -4 5 -14 0 -18",
  26,
).replace("1.9", "1.4");
const mic = path("M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1 -6 0zM6 11v1a6 6 0 0 0 12 0v-1M12 18v4M9 22h6", 25);
const keys =
  '<div id="keyboard">' +
  row(letters("йцукенгшщзхъ")) +
  row(letters("фывапролджэ")) +
  row(
    key(path("M12 3l10 10h-5v8H7v-8H2z", 20), "fn wide") +
      letters("ячсмитьбю") +
      key(path("M8 5h12q2 0 2 2v10q0 2-2 2H8l-6-7zM12 9l6 6m0-6-6 6", 22), "fn wide"),
  ) +
  row(
    key("123", "fn large") +
      key(path("M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M8.5 10h.1m6.8 0h.1M8 14q4 5 8 0", 23), "fn wide") +
      key("Пробел", "space") +
      key("Найти", "fn large blue"),
  ) +
  '<div id="foot">' +
  globe +
  mic +
  "</div></div>";
const mapView =
  '<div id="mapPanel">' +
  image("locate") +
  image("waiting") +
  image("found") +
  '<div id="mapBox"><div id="blocks">' +
  district() +
  '<div id="pulse"></div><div id="point"></div><div id="drop"></div></div>' +
  image("zoom", "mapScale") +
  image("credit", "mapCredit") +
  "</div></div>";
phone(
  "device",
  '<div id="content"><div id="order">' +
    image("before") +
    image("ready") +
    '<div id="tapState"></div></div><div id="shade"></div>' +
    '<div id="searchPanel"><div id="sheet">' +
    image("search") +
    image("start") +
    image("typing") +
    '<div id="type"></div></div>' +
    keys +
    "</div>" +
    mapView +
    '<div id="finish">' +
    image("details") +
    "</div></div>",
);
sel("#old i").innerHTML = path(
  "M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2H9l-6 4V6a2 2 0 0 1 2-2ZM7 9h10M7 13h7",
  42,
);
el("arrow").innerHTML = path("M2 12h19M14 5l7 7-7 7", 66).replace("1.9", "2.6");
sel("#new i").innerHTML = path("M5 12l5 5 9-11", 40).replace("1.9", "3");
const taps = [
  [126, 195, 674],
  [432, 195, 688],
  [459, 195, 728.5],
  [510, 195, 726],
];
function touches(n) {
  ring.remove();
  const event = taps.find(([at]) => n >= at && n - at < 7.2);
  if (!event) return;
  const [at, x, y] = event,
    age = n - at;
  const d = (120 - 40 * clamp(age / 4.5)) / scale;
  Object.assign(ring.style, {
    left: x + "px",
    top: 54 + y + "px",
    width: d + "px",
    height: d + "px",
    opacity: 0.6 * clamp((7.2 - age) / 2.7),
  });
  sel(".glass").append(ring);
}
// Seventeen typing beats include the typo, backspace and short address abbreviations.
const typed = [
  "",
  "у",
  "ул. ",
  "ул. Н",
  "ул. Но",
  "ул. Нов",
  "ул. Ново",
  "ул. Новос",
  "ул. Новосд",
  "ул. Новос",
  "ул. Новосл",
  "ул. Новосло",
  "ул. Новослоб",
  "ул. Новослобод",
  "ул. Новослободск",
  "ул. Новослободская",
  "ул. Новослободская, д. ",
  "ул. Новослободская, д. 2…",
];
function search(n) {
  const keysDown = 1 - ease(n, 90, 102);
  const k = n < 42 || n >= 90 ? 0 : Math.min(17, 1 + Math.floor((n - 42) / 2.5));
  const shift = -260 * keysDown + (k ? 56 * (1 - ease(n, 42, 48)) : 0);
  style("keyboard", { transform: "translateY(" + 282 * (1 - keysDown) + "px)" });
  style("sheet", { height: 314 + (k ? 56 : 0) + "px", transform: "translateY(" + shift + "px)" });
  show("typing", k > 0);
  show("search", n >= 90);
  show("start", k === 0 && n < 90);
  el("type").textContent = typed[k];
  show("type", n < 90);
  el("type").style.setProperty("--blink", +(n < 54 || (n >= 60 && n < 75) || n >= 80));
  const keychar = n >= 42 && n < 85 && (n - 42) % 2.5 < 1.25 ? typed[k].slice(-1) : "";
  for (const key of document.querySelectorAll(".key"))
    key.classList.toggle("down", keychar !== "" && key.textContent === keychar && k !== 9);
}
function mapFrame(n) {
  const delta = (60 / scale) * ease(n, 378, 408);
  style("blocks", { transform: "translateX(" + delta + "px)" });
  show("locate", n < 216);
  show("waiting", n >= 216 && n < 252);
  show("found", n >= 252);
  const pulse = ((n - 216) % 21) / 21;
  style("pulse", {
    opacity: n < 216 || n >= 249 ? 0 : 0.44 * (1 - pulse) * clamp((249 - n) / 6),
    transform: "scale(" + (1 + 2.6 * pulse) + ")",
  });
  const jump = ease(n, 240, 249);
  style("point", { opacity: +(n >= 216), transform: "scale(" + (n < 240 ? 0.68 : 0.68 + 0.32 * jump) + ")" });
  style("drop", {
    opacity: n < 240 || n >= 249 ? 0 : Math.min(clamp((n - 239) / 2), clamp((249 - n) / 2)),
    transform: "translateY(" + -58 * (1 - jump) + "px) scale(" + (1 - 0.22 * jump) + ")",
  });
}
function camera(n) {
  const move = (a, b) => ease(n, a, a + 15) - ease(n, b - 15, b);
  const geo = move(129, 210),
    addr = move(264, 348);
  const z = scale * (1 + 0.6 * (geo + addr));
  const y = -50 * geo - 379 * addr;
  style("device", { transform: "translateY(" + y + "px) scale(" + z + ")" });
}
function title(n) {
  const t = n / 30;
  const focus = ease(t, 0.95, 1.2);
  style("device", {
    filter: n < 36 ? "blur(" + 10 * (1 - focus) + "px) brightness(" + (0.55 + 0.45 * focus) + ")" : "none",
  });
  style("title", {
    opacity: Math.min(clamp((t - 0.12) / 0.3), clamp((1.1 - t) / 0.2)),
    transform: "translateY(calc(-50% - " + 60 * ease(t, 0.9, 1.1) + "px))",
  });
}
function caption(n) {
  const entry = clamp((n - 264) / 7.5);
  const r = el("content").getBoundingClientRect();
  const upper = r.top + (r.width / 390) * 630.19;
  style("ps", {
    top: upper - 124 + "px",
    opacity: Math.min(entry, clamp((348 - n) / 6)),
    transform: "translateX(-50%) scale(" + (0.92 + 0.08 * entry) + ")",
  });
}
function shot(n) {
  const mapIn = ease(n, 129, 139.5),
    detailsIn = ease(n, 435, 447),
    closed = ease(n, 462, 474);
  show("searchPanel", n < 140);
  if (n < 140) search(n);
  const showMap = n >= 129 && n < 447;
  style("mapPanel", {
    display: showMap ? "block" : "none",
    transform: "translateX(" + 100 * (1 - mapIn) + "%) translateY(" + 100 * detailsIn + "%)",
  });
  if (showMap) mapFrame(n);
  style("finish", {
    display: n >= 435 && n < 474 ? "block" : "none",
    transform: "translateY(" + 100 * (1 - detailsIn + closed) + "%)",
  });
  style("shade", { opacity: 1 - closed });
  show("before", n < 462);
  show("ready", n >= 462);
  style("tapState", { opacity: n >= 513 ? clamp((522 - n) / 6) : 0 });
  sel(".glass").style.background = n < 136 ? "#f3f3f3" : n < 440 ? "#fff" : "#f3f3f3";
  touches(n);
}
function frame(n) {
  const end = n >= 546;
  const phase = 50 + 4 * Math.sin((Math.PI * n) / 180);
  style("ground", {
    background: end
      ? "linear-gradient(#ff004d,#ff7a1a)"
      : "linear-gradient(#7fd6c2,#b9dc9e " + phase + "%,#f3e27a)",
  });
  show("scene", !end);
  if (!end) {
    camera(n);
    shot(n);
    title(n);
    caption(n);
  } else {
    style("title", { opacity: 0 });
    style("ps", { opacity: 0 });
    ring.remove();
  }
  style("end", { opacity: +end });
  [...el("end").children].forEach((node, i) => {
    node.style.opacity = +(n >= [546, 552, 561, 570][i]);
    if (i === 0) node.style.transform = "scale(" + (0.8 + 0.2 * ease(n, 546, 552)) + ")";
  });
}
