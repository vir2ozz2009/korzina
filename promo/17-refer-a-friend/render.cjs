const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 5, 12, 14, 24, 36, 46, 48, 60, 63, 72, 74, 80, 84, 86, 96, 108, 114, 120, 126, 129, 132, 144, 156, 162, 165, 168,
  180, 192, 194, 198, 204, 216, 220, 228, 240, 244, 246, 252, 258, 264, 276, 277, 285, 288, 300, 306, 312, 314, 324,
  336, 340, 348, 360, 369, 372, 378, 384, 396, 405, 408, 420, 427, 429, 432, 444, 450, 456, 464, 468, 480, 483, 488,
  492, 504, 506, 510, 513, 516, 517, 522, 525, 528, 540, 547, 552, 564, 570, 573, 576, 580, 582, 585, 588, 600, 610,
  612, 614, 618, 621, 624, 627, 636, 646, 648, 651, 660, 672, 675, 677, 678, 684, 693, 696, 702, 708, 716, 720, 732,
  736, 744, 756, 765, 767,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 768 }, (_, i) => i);
  for (const n of frames) {
    await page.evaluate((n) => frame(n), n);
    const img = await page.screenshot({ type: "png", timeout: 40000 });
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
