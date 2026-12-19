const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 12, 13, 23, 24, 25, 26, 27, 28, 35, 36, 37, 48, 59, 60, 61, 71, 72, 73, 79, 84, 86, 87, 88, 95, 96, 97, 107, 108,
  109, 118, 120, 125, 126, 127, 128, 129, 130, 132, 140, 141, 142, 144, 147, 156, 161, 162, 163, 164, 165, 166, 167,
  168, 180, 181, 182, 191, 192, 197, 198, 199, 200, 201, 202, 204, 212, 213, 214, 216, 225, 228, 240, 252, 253, 264,
  269, 270, 271, 275, 276, 277, 284, 285, 286, 288, 298, 300, 305, 306, 307, 308, 309, 310, 312, 319, 320, 321, 324,
  336, 347, 348, 349, 350, 351, 352, 355, 359, 360, 361, 365, 366, 367, 372, 380, 381, 382, 384, 396, 401, 408, 410,
  411, 412, 420, 425, 426, 427, 432, 437, 444, 450, 451, 452, 455, 456, 457, 467, 468, 469, 473, 474, 475, 477, 480,
  492, 498, 504, 515, 516, 517, 528, 530, 540, 545, 546, 547, 552, 557, 558, 559, 562, 564, 576, 587, 588, 600, 612,
  614, 624, 636, 640, 648, 660, 672, 678, 684, 695, 696, 697, 701, 702, 703, 708, 710, 711, 712, 717, 719, 720, 721,
  732, 744, 745, 756, 768, 769, 780, 784, 785,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 786 }, (_, i) => i);
  for (const n of frames) {
    await page.evaluate((n) => frame(n), n);
    const img = await page.screenshot({ type: "png", timeout: 10000 });
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
