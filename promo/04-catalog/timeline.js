const el = (id) => document.getElementById(id),
  scale = 1500 / 870;
const path = (d, s = 24) =>
  '<svg viewBox="0 0 24 24" width="' +
  s +
  '" height="' +
  s +
  '" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  d +
  '"/></svg>';
function phone(id, html) {
  el("scene").insertAdjacentHTML(
    "beforeend",
    '<div class="phone" id="' +
      id +
      '"><i class="side"></i><div class="glass">' +
      html +
      '<div class="status"><span>9:41</span><svg width="81" height="17" viewBox="0 0 81 17" fill="currentColor"><path d="M0 10h3v5H0zm5-3h3v8H5zm5-3h3v11h-3zm5-3h3v14h-3z"/><path d="M24 6q9-8 18 0m-15 3q6-5 12 0m-9 3q3-3 6 0" stroke="currentColor" fill="none" stroke-width="2.4"/><circle cx="33" cy="14" r="1.2"/><rect x="49" y="2" width="26" height="13" rx="4" stroke="currentColor" fill="none"/><rect x="51" y="4" width="22" height="9" rx="2"/><rect x="77" y="6" width="2" height="5" rx="1"/></svg></div><div class="island"></div><div class="handle"></div></div></div>',
  );
}

const topBar =
  '<div class="mini"><div class="panel telegram">Закрыть<strong>Лавка у Марины</strong>' +
  path("M2 12a10 10 0 0 1 20 0a10 10 0 0 1-20 0M7 12h.1M12 12h.1M17 12h.1") +
  "</div></div>";

const ring = document.createElement("div");
ring.id = "ring";
const clamp = (x) => Math.min(1, Math.max(0, x));
function ease(t, a, b) {
  const x = clamp((t - a) / (b - a));
  if (x === 0 || x === 1) return x;
  let lo = 0,
    hi = 1,
    m;
  for (let i = 0; i < 17; i++) {
    m = (lo + hi) / 2;
    if (3 * m * (1 - m) * (0.65 * (1 - m) + 0.35 * m) + m ** 3 < x) lo = m;
    else hi = m;
  }
  return m * m * (3 - 2 * m);
}
const sel = (q) => document.querySelector(q);
const style = (id, s) => Object.assign(el(id).style, s);
const show = (id, on) => style(id, { display: on ? "block" : "none" });
const gallery = [
  "bread",
  "crumb",
  "loaf",
  "croissant",
  "cat-bakery",
  "col-breakfast",
  "strawberry",
  "cat-fruit",
  "granola",
  "milk",
  "curd",
  "cat-milk",
];
const picker = `<div id="veil"></div><div id="gallery">
<header><span>Отменить</span><div><b>Фото</b><span>Альбомы</span></div><strong>Добавить</strong></header>
<main>${gallery.map((k) => '<div class="thumb"><img src="assets/' + k + '.webp"><i></i></div>').join("")}</main>
<footer><span>Просмотреть</span><span id="selected"></span></footer></div>`;
function pic(name, x, y, c = "") {
  return '<img src="assets/' + name + '.webp" style="left:' + x + "px;top:" + y + 'px" class="' + c + '">';
}
function rail(k, y, xs) {
  return pic(k, 0, y) + xs.map((x, i) => pic(k + i, x, y + 52)).join("");
}
const footer = pic("search", 12, 680, "action") + pic("cart", 180, 680, "action");
const cards = Array.from({ length: 6 }, (_, i) => {
  const x = 12 + (i % 2) * 189,
    y = 315 * Math.floor(i / 2);
  return (
    '<div class="tile" style="left:' +
    x +
    "px;top:" +
    (164 + y) +
    "px;background-position:-" +
    x +
    "px -" +
    (56 + y) +
    'px"></div>'
  );
}).join("");
const home =
  '<div id="page">' +
  pic("berry", 12, 56, "banner") +
  pic("bake", 331.094, 56, "banner") +
  pic("shortcuts", 0, 228) +
  rail("cat", 284, [12, 101.36, 190.72, 280.08, 369.44]) +
  rail("col", 469.4, [12, 118.9, 225.7, 332.6]) +
  pic("goods", 0, 705.2) +
  "</div>" +
  '<div style="width:390px;height:50px;background:#f3f3f3">' +
  pic("shop", 0, 0) +
  "</div>" +
  footer;
const book = `<div id="book"><svg width="93" height="101" viewBox="0 0 93 101">
<path fill="white" d="M18 8Q18 1 26 1H66L90 25V92Q90 100 82 100H26Q18 100 18 92Z"/>
<path fill="#bce5cd" d="M66 1L90 25H73Q66 25 66 18Z"/>
<rect x="28" y="34" width="50" height="51" fill="#119561" rx="4"/>
<path stroke="#f9fff8" stroke-width="2" d="M28 47H78M28 60H78M28 73H78M49 34V85M64 34V85"/>
<rect x="1" y="36" width="43" height="43" rx="6" fill="#076a43"/><path d="M14 46L31 69M31 46L14 69" stroke="white" stroke-width="5"/></svg><b>товары.xlsx</b></div>`;
function frameBox(id) {
  return '<iframe id="' + id + '" title="' + id + '"></iframe>';
}
const scenePhone = (name, body, extra = "", seller = false) =>
  phone(
    name,
    (seller ? topBar.replace("Лавка у Марины", "Korzina") : topBar) +
      '<div class="screen shelf">' +
      body +
      "</div>" +
      extra,
  );
scenePhone("opening", frameBox("catalog") + cards + footer);
scenePhone("editor", frameBox("form"), picker, true);
scenePhone("excel", frameBox("table"), book, true);
scenePhone("shop", home);
sel(".ok").innerHTML = path("M5 12l5 5 9-11", 56).replace("1.9", "2.8");
let form, table, packs, photoY, packY, boxY, uploadY, field, measure, caret, changeRows;
const root = (doc, s) => doc.querySelector(s);
const rect = (doc, s) => root(doc, s).getBoundingClientRect();
const centerY = (doc, s) => {
  const r = rect(doc, s);
  return r.y + r.height / 2;
};
async function mount(fragments) {
  const load = Object.entries(fragments).map(
    ([id, html]) =>
      new Promise((resolve) => {
        const f = el(id);
        f.onload = async () => {
          const doc = f.contentDocument;
          await Promise.all(Array.from(doc.images, (i) => i.decode()));
          await doc.fonts.ready;
          resolve();
        };
        f.srcdoc = '<!doctype html><html lang="ru"><meta charset="utf-8">' + html + "</html>";
      }),
  );
  await Promise.all(load);
  await Promise.all(Array.from(document.images, (i) => i.decode()));
  await document.fonts.ready;
  form = el("form").contentDocument;
  table = el("table").contentDocument;
  field = root(form, "input");
  measure = form.createElement("canvas").getContext("2d");
  caret = form.createElement("span");
  caret.style.cssText =
    "position:absolute;bottom:11px;height:22px;width:2px;background:#077afa;border-radius:1px;";
  field.parentElement.style.position = "relative";
  field.parentElement.appendChild(caret);
  photoY = centerY(form, "#empty .smm-section>button") - 440;
  packY = rect(form, "#single").y - 269;
  packs = [...form.querySelectorAll("#packs .smm-row")].slice(0, 2);
  uploadY = centerY(table, "#upload");
  changeRows = [...table.querySelectorAll("#rows>p")];
  table.body.append(root(table, "nav"));
  root(table, "#preview").hidden = false;
  const first = changeRows[0].getBoundingClientRect().top;
  changeRows.forEach((item) => (item.dataset.edge = item.getBoundingClientRect().bottom - first));
  root(table, "#preview").hidden = true;
  root(table, "#done").hidden = false;
  boxY = rect(table, "#done h3").top;
  root(table, "#done").hidden = true;
  frame(0);
}
const range = (t, a, b) => clamp((t - a) / (b - a));
const intro = (t, a, b) => 0.5 - 0.5 * Math.cos(Math.PI * range(t, a, b));
function translate(element, y) {
  element.style.transform = "translateY(" + y + "px)";
}
function phase(id, t, begin, finish, zoom = 0, down = false) {
  const y =
    1700 * ((begin ? 1 - ease(t, begin, begin + 0.4) : 0) + (down ? 1 : -1) * ease(t, finish, finish + 0.4));
  const active = Math.abs(y) < 1699;
  style(id, {
    visibility: active ? "visible" : "hidden",
    transform: "translateY(" + (y - 88 * zoom) + "px) scale(" + scale * (1 + 0.6 * zoom) + ")",
  });
  return active;
}
const touches = [2.6, 3.2, 3.5, 3.8, 4.2, 13.6];
function touch(t) {
  ring.remove();
  const i = touches.findIndex((x) => t >= x - 1e-5 && t < x + 0.24);
  if (i < 0) return;
  const dt = t - touches[i];
  const [x, y] = [
    [195, 528],
    [64.3, 189.3],
    [195, 189.3],
    [325.7, 189.3],
    [340, 90],
    [195, 88 + uploadY],
  ][i];
  const size = (120 - 40 * clamp(dt / 0.15)) / scale;
  Object.assign(ring.style, {
    width: size + "px",
    height: size + "px",
    opacity: 0.6 * clamp((0.24 - dt) / 0.09),
    left: x + "px",
    top: y + "px",
  });
  sel((i === 5 ? "#excel" : "#editor") + " .glass").appendChild(ring);
}
function editorAt(t) {
  const slide = ease(t, 2.7, 3.1) - ease(t, 4.3, 4.64);
  style("gallery", {
    transform: "translateY(" + 800 * (1 - slide) + "px)",
    visibility: slide ? "visible" : "hidden",
  });
  style("veil", { opacity: slide });
  const count = [3.3, 3.6, 3.9].filter((at) => t + 1e-6 >= at).length;
  sel("#gallery strong").style.color = count ? "#087efa" : "#acacb0";
  el("selected").textContent = count ? "Выбрано: " + count : "";
  document.querySelectorAll(".thumb").forEach((el, i) => {
    el.classList.toggle("chosen", i < count);
    el.lastElementChild.textContent = i < count ? i + 1 : "";
  });
  const sheet = ease(t, 4.28, 4.49) - ease(t, 5.28, 5.52);
  root(form, "#curtain").style.opacity = sheet;
  translate(root(form, "#sheet"), (1 - sheet) * 380);
  form.querySelectorAll("[data-photo-id] [role=status]").forEach((o, i) => {
    const u = range(t, 4.4, 5.14 + 0.125 * i);
    o.style.opacity = clamp((1 - u) * 17);
    root(o, "span").textContent = Math.round(u * 100) + "%";
    root(o, "svg").style.transform = "rotate(" + u * 430 + "deg)";
    root(o, "[role=progressbar]>span").style.width = u * 100 + "%";
  });
  root(form, "#empty").hidden = t >= 5.13;
  root(form, "#cover").hidden = t < 5.13;
  const save = root(form, "section>div:last-child");
  Object.assign(save.style, {
    position: "fixed",
    bottom: "0",
    left: "0",
    width: "390px",
    display: t >= 5.13 ? "block" : "none",
  });
  const offset = photoY * (1 - intro(t, 5.39, 5.85)) + packY * intro(t, 8.2, 8.78);
  translate(root(form, "main"), -offset);
  const s = "Хлеб на закваске".slice(0, Math.max(0, Math.floor((t - 5.8) * 12 + 1e-6)));
  field.value = s;
  root(form, "h1").textContent = s.trim() || "Новый товар";
  const editing = t >= 5.8 && t < 8.12;
  field.style.fontSize = editing ? "16px" : "";
  field.style.boxShadow = editing ? "inset 0 0 0 1px var(--ring)" : "";
  measure.font = form.defaultView.getComputedStyle(field).font;
  caret.style.left = 16 + measure.measureText(s).width + "px";
  caret.style.opacity = +(editing && (t - 5.8) % 0.78 < 0.51);
  root(form, "#single").hidden = t >= 8.8;
  root(form, "#packs").hidden = t < 8.8;
  packs.forEach((row, i) => {
    const a = 8.8 + 1.2 * i;
    const name = i ? "Половинка" : "Целый",
      price = i ? "150" : "290";
    row.style.display = t + 1e-6 >= a ? "block" : "none";
    root(row, ".text-label").textContent = name.slice(0, Math.max(0, Math.ceil((t - a + 0.015) * 12)));
    root(row, ".tabular-nums").firstChild.textContent = price.slice(
      0,
      Math.max(0, Math.floor((t - a - 0.74) * 12 + 1e-6)),
    );
    root(row, ".text-small").style.visibility = t >= (i ? 10.96 : 11.2) ? "visible" : "hidden";
  });
}
function excelAt(t) {
  const take = ease(t, 14, 14.6),
    settle = ease(t, 14.32, 14.6);
  style("book", {
    transform:
      "translateY(" +
      (-150 * (1 - take) + (88 + uploadY - 62) * take) +
      "px) scale(" +
      (1 - 0.81 * settle) +
      ")",
    opacity: t >= 14 && t < 14.6 ? 1 : 0,
  });
  const mode = t < 14.6 ? "idle" : t < 15 ? "checking" : t < 17.6 ? "preview" : "done";
  for (const key of ["checking", "preview", "done"]) root(table, "#" + key).hidden = key !== mode;
  root(table, "#upload").disabled = mode === "checking";
  for (const button of table.querySelectorAll("#preview button"))
    button.style.visibility = t >= 17.33 ? "visible" : "hidden";
  const amount = Math.max(0, Math.min(40, Math.floor((t - 15) / 0.06 + 1e-6) + 1));
  changeRows.forEach((o, i) => (o.hidden = i >= amount));
  const main = root(table, "main");

  const edge = (i) => (i < 0 ? 0 : Number(changeRows[i].dataset.edge));
  const u = clamp((t - 15) / 0.06 - amount + 1);
  const shift =
    mode === "preview"
      ? Math.max(0, edge(amount - 2) * (1 - u) + edge(amount - 1) * u - 166 + 92 * ease(t, 17.13, 17.44))
      : 0;
  // The preview follows the row being checked. The receipt returns to the top.
  translate(main, -shift);
  root(table, "nav").style.position = "fixed";
  root(table, "nav").style.bottom = "12px";
  const percentage = range(t, 17.6, 17.85);
  const tipTop = 1050 + scale * (88 + boxY - 422) - 146;
  style("pa", {
    top: tipTop + "px",
    opacity: Math.min(percentage, clamp((19 - t) / 0.2)),
    transform: "translateX(-50%) scale(" + (0.92 + 0.08 * percentage) + ")",
  });
}
function frame(n) {
  const t = n / 30;
  const zoom = ease(t, 11.4, 11.9) - ease(t, 12.3, 12.8);
  if (phase("opening", t, 0, 2)) {
    document.querySelectorAll(".tile").forEach((o, i) => {
      const u = range(t, i * 0.08, i * 0.08 + 0.24);
      o.style.opacity = clamp(u * 1.6);
      o.style.transform = "scale(" + (0.9 + 0.1 * ease(u, 0, 1)) + ")";
    });
  }
  if (phase("editor", t, 2, 13, zoom)) editorAt(t);
  style("pa", { opacity: 0 });
  if (phase("excel", t, 13, 19)) excelAt(t);
  if (phase("shop", t, 19, 21.8, 0, true)) translate(el("page"), -600 * intro(t, 19.4, 21.8));
  touch(t);
  const up = range(t, 22.9, 23.1);
  style("title", {
    opacity: Math.min(range(t, 22.12, 22.42), 1 - up),
    transform: "translateY(calc(-50% - " + up * 60 + "px))",
  });
  const mid = 50 + 3.6 * Math.sin((Math.PI * t) / 6);
  style("ground", {
    background:
      n >= 696 ? "linear-gradient(#ff004d,#ff7a1a)" : "linear-gradient(#7fd6c2,#b9dca0 " + mid + "%,#f3e27a)",
  });
  style("end", { opacity: +(n >= 696) });
  [...el("end").children].forEach((o, i) => {
    o.style.opacity = +(n >= [696, 702, 720][i]);
    if (!i) o.style.transform = "scale(" + (0.8 + 0.2 * ease(t, 23.2, 23.4)) + ")";
  });
}
