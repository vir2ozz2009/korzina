const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 15, 46, 63, 110, 134, 168, 206, 233, 265, 299, 327, 340, 380, 405, 438, 450, 465, 502, 525, 533, 556, 574, 615,
  640, 679, 709, 743, 776, 800, 824, 826, 837, 853, 876, 886, 897, 899, 909, 910, 927, 945, 962, 965, 970, 1004, 1035,
  1074, 1106, 1127, 1130, 1135, 1140, 1160, 1171, 1187, 1199, 1202, 1219, 1258, 1278, 1310, 1320, 1349, 1365, 1395,
  1420, 1440, 1457, 1488, 1529,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1530 }, (_, i) => i);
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
