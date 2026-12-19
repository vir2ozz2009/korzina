// Schematic tile for the fictional Sadovaya Street. The marked building has local point [243,153].
function district() {
  const ink = "#606268",
    sky = "#91d6ee",
    park = "#b5e3b1";
  let content = '<rect width="486" height="308" fill="#f1f0ea"/><g transform="rotate(-12 243 153)">';
  let seed = 8304;
  const rand = () => (seed = (48271 * seed) % 2147483647) / 2147483647;
  const line = (d, w, c, dash = "") =>
    (content +=
      '<path d="' +
      d +
      '" stroke="' +
      c +
      '" stroke-width="' +
      w +
      '" stroke-linejoin="round" stroke-linecap="round" fill="none" stroke-dasharray="' +
      dash +
      '"/>');
  const poly = (d, c) => (content += '<path d="' + d + '" fill="' + c + '"/>');
  const box = (x, y, w, h, c, b = "none", r = 1.5) =>
    (content +=
      '<rect x="' +
      x +
      '" y="' +
      y +
      '" width="' +
      w +
      '" height="' +
      h +
      '" rx="' +
      r +
      '" fill="' +
      c +
      '" stroke="' +
      b +
      '" stroke-width=".75"/>');
  const circle = (x, y, r, c) =>
    (content += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>');
  const label = (x, y, word, size = 10, angle = 0, color = ink, w = 500, outline = "none") =>
    (content +=
      '<text transform="translate(' +
      x +
      " " +
      y +
      ") rotate(" +
      angle +
      ')" y="' +
      size * 0.325 +
      '" font-size="' +
      size +
      '" fill="' +
      color +
      '" font-weight="' +
      w +
      '" letter-spacing="-.15" style="paint-order:stroke;stroke-linejoin:round" stroke="' +
      outline +
      '" stroke-width="2.2">' +
      word +
      "</text>");
  function house(x, y, w, h, num = null, ox = 0) {
    box(x + 1, y + 1.3, w, h, "#d7d4cc");
    box(x, y, w, h, "#e2d9d0", "#c5b9b1", 1.2);
    if (num)
      label(x + w * 0.5 + ox, y + h * 0.5, num, num === 12 ? 11.3 : 9.6, 12, "#736b66", num === 12 ? 680 : 520);
  }
  function tree(x, y, r) {
    circle(x + 0.45, y + 1, r, "#8dcb95");
    circle(x, y, r, rand() > 0.5 ? "#9bd697" : "#a1d99e");
  }
  box(89, -80, 256, 154, park, "none", 6);
  box(372, 205, 179, 175, park, "none", 7);
  box(-70, 103, 131, 68, "#ceedc3");
  poly("M185 -86C199 -4 169 23 200 37S270 63 298 21S331 14 342 -25L341 -86Z", sky);
  line(
    "M89 51C161 57 175 -37 192 6Q188 33 218 48C246 63 286 63 316 22L357 13M90 -20L140 18L179 73M119 92V35M169 61H244M303 87L306 36M248 86L241 56",
    3.3,
    "#faf4dd",
  );
  line(
    "M89 51C161 57 175 -37 192 6Q188 33 218 48C246 63 286 63 316 22L357 13M90 -20L140 18L179 73M119 92V35M169 61H244M303 87L306 36M248 86L241 56",
    0.55,
    "#dfa681",
    "2 3",
  );
  for (let i = 0; i < 77; i++) {
    const x = 93 + rand() * 245,
      y = -27 + rand() * 97;
    if ((x < 183 || y > 61 || x > 321) && x > 89) tree(x, y, 1.8 + rand() * 2.5);
  }
  poly("M470 195 Q465 234 417 255Q366 284 371 331H526V178Z", sky);
  line("M369 212Q411 238 401 264M413 208V240L382 300M367 250Q426 254 465 199", 3.5, "#fff4ce");
  for (let i = 0; i < 37; i++) tree(380 + rand() * 51, 207 + rand() * 34, 1.8 + rand() * 2.7);
  box(110, 103, 68, 19, "#cae6ba");
  box(262, 109, 41, 24, "#c4e5bc");
  box(213, 240, 79, 21, "#cfebc4");
  let alleys =
    "M-40 85H590M200 88V189M286 92V131Q286 136 278 136H175V173M223 135V90M92 127H165M324 181V137H358M236 184V204M78 254H347M191 190V290M311 191V295M424 90V183M73 29H-5M19 93V182M359 -6H499M387 3V88M20 307V188M223 350V277H293";
  line(alleys, 4.2, "#dcdad5");
  line(alleys, 3.1, "#fff");
  for (let x of [-75, 102, 209, 247, 379, 432])
    for (let y of [295, 320, 346]) {
      for (let i = 0; i < 2; i++) house(x + i * 20, y, 13 + rand() * 5, 11 + rand() * 6);
    }
  for (let x of [-32, 379, 435, 488])
    for (let y of [-68, -43, 9, 35, 55, 104, 137, 157]) {
      if (x === -32 || y < 88 || x > 368) house(x, y, 27 + rand() * 13, 13 + rand() * 5);
    }
  house(12, 38, 44, 19, 6);
  house(14, 62, 29, 13);
  house(44, 62, 12, 13);
  house(29, 98, 21, 52, 3);
  house(20, 155, 37, 15, 6);
  house(97, 100, 12, 36);
  house(118, 101, 35, 15);
  house(161, 101, 26, 15);
  house(99, 144, 38, 24, 8);
  house(145, 140, 15, 28);
  house(168, 143, 25, 25, 10);
  house(208, 104, 11, 24);
  house(228, 104, 37, 16);
  house(295, 103, 39, 16);
  house(210, 144, 14, 23);
  house(229, 141, 53, 25, 12, 11);
  house(291, 142, 25, 24, 14);
  house(328, 138, 10, 28);
  house(32, 202, 20, 32);
  house(25, 242, 33, 39, 5);
  house(103, 204, 25, 38, 7);
  house(136, 204, 42, 18, 9);
  house(152, 221, 17, 23);
  house(206, 207, 45, 23, 11);
  house(260, 207, 37, 23, 13);
  house(324, 208, 15, 34);
  house(99, 265, 43, 18);
  house(151, 262, 28, 23);
  house(201, 262, 29, 10);
  house(238, 263, 59, 17);
  house(322, 262, 21, 16);
  for (let i = 0; i < 19; i++) {
    tree(95 + i * 13.1, 175, 1 + rand() * 1.7);
    tree(98 + i * 13.1, 198, 1 + rand() * 1.65);
  }
  for (let y of [128, 171, 210, 255]) for (let i = 0; i < 3; i++) tree(64, y + i * 7, 1.8 + rand() * 1.5);
  const roads = "M-87 186H613M-80 87H600M355 -128V469M-110 294H575";
  line(roads, 16, "#d1cec6");
  line(roads, 14.1, "#fff");
  line("M78 -80V430", 20, "#ddba86");
  line("M78 -80V430", 18.4, "#ffe1a4");
  line("M78 -80V430", 1.2, "#fff");
  for (let x of [78, 355])
    for (let y of [87, 186, 294]) {
      for (let sign of [-1, 1]) line("M" + (x + sign * 14) + " " + (y - 5) + "v10", 3.3, "#c9c7c3", "1.2 2");
    }
  label(236, 186, "Садовая улица", 12.5, 0, "#53555e", 600, "white");
  label(205, 87, "Парковый переулок", 10.5, 0, ink, 520, "white");
  label(355, 137, "Лесная ул.", 10.8, -90, ink, 500, "white");
  label(78, 139, "проспект Мира", 10, -90, ink, 500, "#ffe3a8");
  label(237, 294, "Зелёная улица", 11.5, 0, ink, 500, "white");
  label(182, 41, "Сквер", 11, 12, "#338051", 600, "#bde8bb");
  const dot = (x, y, c, d) => {
    content += '<g transform="translate(' + x + " " + y + ') rotate(12)">';
    circle(0, 0, 7.4, "#fff");
    circle(0, 0, 6.5, c);
    line(d, 1.25, "white");
    content += "</g>";
  };
  dot(185, 205, "#cf8640", "M-3 -2H2V0Q2 3 0 3H-1Q-3 3 -3 0ZM2 -2Q6 -2 2 1");
  dot(331, 121, "#56a780", "M0 -3V3M-3 0H3");
  dot(114, 131, "#738fc4", "M-2 3V-3H1A2 2 0 0 1 1 1H-2");
  return (
    '<svg width="486" height="308" viewBox="0 0 486 308" text-anchor="middle" xmlns="http://www.w3.org/2000/svg" style="font-family:Inter,sans-serif;letter-spacing:0">' +
    content +
    "</g></svg>"
  );
}
