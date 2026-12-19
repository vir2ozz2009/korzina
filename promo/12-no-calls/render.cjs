const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 14, 32, 49, 59, 79, 98, 107, 119, 122, 128, 145, 157, 168, 182, 197, 206, 221, 225, 228, 235, 247, 261, 268, 275,
  276, 279, 291, 313, 317, 320, 330, 343, 351, 354, 359, 368, 378, 385, 388, 397, 414, 432, 440, 443, 456, 466, 482,
  495, 500, 503, 519, 537, 550, 569, 582, 589, 596, 599, 612, 623, 635, 638, 642, 652, 665, 671, 674, 685, 691, 710,
  716, 739, 748, 751, 756, 767, 781, 805, 816, 831, 832, 857, 859, 862, 871, 879, 896, 913, 938, 953, 975, 1001, 1015,
  1037, 1049, 1050, 1056, 1065, 1074, 1078, 1098, 1138, 1139,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1140 }, (_, i) => i);
  for (const n of frames) {
    await page.evaluate((n) => frame(n), n);
    const img = await page.screenshot({ type: "png", timeout: 30000 });
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
