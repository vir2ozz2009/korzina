const brandName = "Лавка у Марины";
const labels = ["marina_lavka_", "marina"];
const mix = (a, b, u) => a + (b - a) * u;
const letters = [];
const glyphs = (word) => Array.from(word, (c) => "<span>" + c + "</span>").join("");
el("nameText").innerHTML = glyphs(brandName);
const origin = [...el("nameText").children];
const rows = [el("appCard"), el("siteCard")];
rows.forEach((node, k) => (node.querySelector(".slot b").innerHTML = glyphs(labels[k])));
sel(".badge").innerHTML = path(
  "M12 3v4M10 3h2M6 7h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2M9 12v2m6-2v2M1 12v3m22-3v3",
  34,
);
sel("#siteCard .icon").innerHTML = path(
  "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20M4.5 6.5q7.5 2.2 15 0M4.5 17.5q7.5-2.2 15 0",
  91,
).replace("1.9", "1.4");
const cardY = [929, 1195],
  settled = [829, 1091];
function placeLetters() {
  // Map each original glyph to its position in one or both destination fields.
  // A new ending and separators resolve in place.
  style("name", { transform: "translateY(-344px)" });
  rows.forEach((r, k) => {
    r.style.top = cardY[k] - 107 + "px";
    const field = r.querySelector(".slot");
    const fill = field.querySelector("i");
    fill.style.width = "max-content";
    fill.style.transformOrigin = "left";
    fill.style.transform = "scaleX(" + field.offsetWidth / fill.offsetWidth + ")";
    [...field.querySelectorAll("b span")].forEach((out, j) => {
      const src = [8, 9, 10, 11, 12, null, null, 0, 1, 2, 3, 4, null][j];
      const item = { row: k, index: j, out };
      if (src !== null) {
        const rect = origin[src].getBoundingClientRect(),
          dest = out.getBoundingClientRect();
        const ghost = document.createElement("div");
        ghost.className = "glyph";
        el("letters").appendChild(ghost);
        Object.assign(item, {
          ghost,
          from: brandName[src],
          to: out.textContent,
          x0: rect.x + rect.width / 2,
          y0: rect.y + rect.height / 2,
          x1: dest.x + dest.width / 2,
          y1: dest.y + dest.height / 2,
        });
      }
      letters.push(item);
    });
  });
}
function landing(t) {
  const lift = ease(t, 3, 3.38),
    depart = ease(t, 4.6, 5);
  const pulse = ease(t, 2.2, 2.37) - ease(t, 2.37, 2.55);
  // Type at twelve characters/s with two short word breaks.
  const count = origin.filter(
    (_, j) => t + 1e-6 >= 0.3 + (j + 1) / 12 + (j >= 6 ? 7 / 60 : 0) + (j >= 8 ? 7 / 60 : 0),
  ).length;
  for (let i = 0; i < origin.length; i++) {
    origin[i].style.display = i < count ? "inline-block" : "none";
    origin[i].style.opacity = 1 - 0.72 * (ease(t, 3.6, 3.85) - ease(t, 4.34, 4.48));
  }
  style("caret", { opacity: +(t >= 0.14 && t < 2.2 && (t * 2.5) % 1 < 0.62) });
  style("name", {
    visibility: t < 5 ? "visible" : "hidden",
    transform: "translateY(" + (-344 * lift - 830 * depart) + "px) scale(" + (1 + 0.04 * pulse) + ")",
  });
  const rise = ease(t, 7, 7.55);
  const shrink = ease(t, 18, 18.5);
  const expand = ease(t, 8.4, 9);
  const siteIn = ease(t, 18, 18.55);
  const relay = ease(t, 18.9, 19.4);
  const siteOpen = ease(t, 19.4, 20);
  const appProgress = expand - shrink;
  const morph = t < 19 ? appProgress : siteOpen;
  const y0 = mix(cardY[0], settled[0], depart) + 131 * rise - 131 * shrink - 1030 * relay;
  const y1 = mix(cardY[1], settled[1], depart) + 1070 * (rise - siteIn) - 131 * relay;
  const highlight = ease(t, 4.85, 5) - ease(t, 6.8, 7);
  const wordColor =
    "rgb(" + [mix(25, 255, highlight), mix(25, 51, highlight), mix(31, 95, highlight)].map(Math.round).join(",") + ")";
  rows.forEach((r, k) => {
    const intro = ease(t, 3 + k * 0.06, 3.32 + k * 0.06);
    const phase = k ? siteOpen : appProgress;
    const alpha = intro * (1 - clamp(phase * 2.65));
    r.style.top = mix(k ? y1 : y0, 1050, phase) - 107 + "px";
    r.style.background = phase > 0 ? "transparent" : "white";
    r.style.boxShadow = phase > 0 ? "none" : "";
    r.style.transform = "translateY(" + 85 * (1 - intro) + "px) scale(" + (1 - 0.055 * (1 - intro)) + ")";
    r.style.opacity = alpha;
    r.style.visibility = alpha ? "visible" : "hidden";
    r.style.zIndex = "2";
    r.querySelector(".slot i").style.opacity = 1 - ease(t, 3.74, 4.28);
    r.querySelector(".slot b").style.color = wordColor;
  });
  style("letters", { zIndex: 3 });
  for (const d of letters) {
    if (!d.ghost) {
      d.out.style.opacity = ease(t, 4.17, 4.4);
      continue;
    }
    const stagger = (d.index % 7) * 0.016 + d.row * 0.032;
    const end = 4.29 + (d.index % 6) * 0.016 + d.row * 0.03;
    const u = ease(t, 3.6 + stagger, end);
    const arc = 4 * u * (1 - u);
    const x = mix(d.x0, d.x1, u) + arc * (d.row ? 290 : d.index >= 7 ? 108 : -45);
    const y = mix(d.y0, d.y1, u) + arc * (d.row ? 47 : d.index >= 7 ? -102 : 18);
    d.out.style.opacity = clamp((u - 0.89) / 0.11);
    const flying = u > 0 && u < 1;
    d.ghost.style.display = flying ? "block" : "none";
    if (flying) {
      d.ghost.textContent = u < 0.39 ? d.from : d.to;
      d.ghost.style.opacity = Math.min(1, u * 10, (1 - u) * 10);
      d.ghost.style.transform =
        "translate(" + x + "px," + y + "px) translate(-50%,-50%) scale(" + (1 + 0.12 * (1 - u)) + ")";
    }
  }
  // The same mask carries the two address cards into the one phone.
  const w = mix(840, 416 * scale, ease(morph, 0, 0.38)),
    h = mix(214, 1500, morph);
  const cy = mix(t < 19 ? y0 : y1, 1050, morph);
  const radius = mix(40, 70 * scale, morph);
  const edge = (1080 - w) / 2;
  const top = cy - h / 2;
  style("plate", {
    visibility: morph > 0 ? "visible" : "hidden",
    width: w + "px",
    height: h + "px",
    left: edge + "px",
    top: top + "px",
    borderRadius: radius + "px",
  });
  style("device", {
    visibility: morph > 0 ? "visible" : "hidden",
    opacity: clamp((morph - 0.26) / 0.62),
    clipPath:
      morph === 1 ? "none" : "inset(" + top + "px " + edge + "px " + (1920 - h - top) + "px round " + radius + "px)",
  });
  style("mobile", { transform: "scale(" + scale + ")" });
}
