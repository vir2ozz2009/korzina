const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 3, 4, 12, 18, 24, 33, 35, 36, 42, 44, 48, 54, 60, 66, 72, 78, 84, 87, 96, 102, 108, 117, 120, 123, 126, 131,
  132, 139, 142, 144, 147, 156, 166, 168, 169, 172, 180, 184, 186, 189, 192, 201, 204, 208, 216, 217, 224, 228,
  231, 240, 243, 249, 250, 252, 253, 264, 265, 266, 274, 276, 288, 292, 300, 304, 311, 312, 315, 318, 321, 324,
  333, 336, 340, 343, 348, 350, 359, 360, 371, 372, 377, 381, 384, 387, 396, 399, 405, 408, 417, 420, 427, 432,
  433, 439, 444, 450, 456, 464, 468, 480, 481, 484, 492, 496, 504, 505, 516, 524, 527, 528, 538, 540, 546, 548,
  552, 561, 564, 576, 582, 588, 600, 609, 612, 613, 624, 636, 642, 648, 654, 657, 660, 669, 672, 678, 684, 688,
  690, 696, 702, 708, 714, 720, 729, 732, 741, 744, 756, 759, 768, 769, 774, 780, 786, 792, 798, 804, 816, 828,
  834, 840, 845, 846, 852, 861, 864, 867, 870, 876, 888, 900, 912, 915, 924, 935,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 936 }, (_, i) => i);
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
