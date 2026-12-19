const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 6, 15, 28, 45, 64, 68, 72, 75, 78, 87, 92, 101, 107, 115, 123, 132, 142, 155, 168, 190, 199, 208, 215, 221, 228,
  235, 240, 242, 247, 254, 261, 264, 272, 278, 282, 306, 308, 312, 318, 322, 345, 354, 356, 368, 371, 375, 381, 389,
  398, 404, 412, 428, 438, 470, 493, 496, 503, 509, 515, 516, 523, 535, 540, 543, 550, 564, 577, 591, 611, 624, 648,
  651, 666, 672, 681, 687, 690, 695, 708, 711, 717, 725, 741, 753, 762, 765, 776, 786, 789, 809, 822, 825, 835, 858,
  864, 873, 886, 900, 903, 909, 915, 924, 930, 940, 951, 952, 959, 964, 965, 974, 975, 977, 1005, 1008, 1019, 1030,
  1032, 1048, 1052, 1059, 1065, 1067, 1070, 1075, 1081, 1085, 1086, 1092, 1100, 1101, 1109, 1110, 1128, 1135, 1150,
  1155, 1173, 1175,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1176 }, (_, i) => i);
  for (const n of frames) {
    await page.evaluate((n) => frame(n), n);
    const img = await page.screenshot({ type: "png", timeout: 60000 });
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
