const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 3, 4, 12, 18, 24, 33, 35, 36, 42, 44, 48, 54, 60, 66, 72, 78, 84, 87, 96, 102, 108, 117, 120, 123, 126, 131,
  132, 139, 142, 144, 147, 156, 166, 168, 169, 172, 180, 184, 186, 189, 192, 201, 204, 208, 216, 217, 224, 228,
  231, 240, 243, 249, 250, 252, 253, 264, 265, 266, 274, 276, 288, 292, 300, 304, 311, 312, 315, 318, 321, 324,
  333, 336, 340, 343, 348, 350, 359, 360, 371, 372, 377, 381, 384, 387, 396, 399, 405, 408, 417, 420, 427, 432,
  433, 439, 444, 450, 456, 464, 468, 480, 481, 484, 492, 496, 501, 504, 507, 516, 528, 533, 539, 540, 550, 552,
  553, 559, 564, 574, 576, 582, 588, 589, 600, 612, 613, 624, 635, 636, 648, 650, 655, 658, 660, 661, 666, 672,
  684, 687, 696, 704, 708, 710, 720, 732, 741, 744, 750, 756, 763, 768, 774, 777, 780, 786, 789, 792, 801, 804,
  810, 816, 820, 822, 826, 828, 834, 840, 846, 851, 852, 861, 864, 873, 876, 884, 888, 891, 900, 901, 906, 911,
  912, 918, 924, 930, 936, 946, 948, 960, 966, 969, 972, 977, 978, 984, 993, 996, 999, 1002, 1004, 1008, 1020,
  1032, 1044, 1047, 1056, 1067,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1068 }, (_, i) => i);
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
