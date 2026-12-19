const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 6, 15, 45, 64, 68, 72, 78, 87, 92, 115, 132, 142, 168, 190, 208, 216, 220, 225, 228, 235, 240, 248, 253, 263, 273,
  282, 300, 305, 310, 319, 322, 325, 331, 333, 335, 336, 340, 344, 347, 348, 350, 352, 357, 358, 362, 364, 375, 404,
  411, 412, 418, 419, 420, 422, 423, 433, 441, 452, 462, 486, 488, 492, 499, 502, 532, 534, 540, 548, 558, 563, 572,
  578, 584, 588, 593, 608, 625, 650, 652, 682, 700, 706, 719, 726, 736, 738, 750, 755, 770, 794, 800, 810, 814, 820,
  834, 856, 861, 881, 894, 918, 936, 942, 957, 960, 976, 978, 987, 999, 1011, 1026, 1032, 1046, 1056, 1070, 1079, 1092,
  1105, 1109, 1128, 1131, 1139, 1143, 1154, 1163, 1185, 1205, 1207, 1210, 1216, 1222, 1230, 1237, 1249, 1270, 1280,
  1293, 1299, 1306, 1314, 1319, 1328, 1336, 1341, 1351, 1369, 1398, 1422, 1432, 1452, 1476, 1485, 1492, 1499, 1505,
  1506, 1512, 1521, 1528, 1530, 1555, 1575, 1593, 1595,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1596 }, (_, i) => i);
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
