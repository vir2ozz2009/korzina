const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 6, 15, 45, 64, 68, 72, 78, 87, 92, 115, 132, 142, 168, 190, 208, 228, 230, 238, 242, 255, 284, 291, 298, 300, 302,
  303, 313, 321, 332, 342, 366, 368, 372, 379, 382, 412, 414, 420, 428, 438, 443, 452, 458, 464, 468, 473, 488, 505,
  530, 532, 562, 580, 586, 599, 606, 616, 618, 630, 635, 650, 674, 680, 690, 694, 700, 714, 736, 741, 761, 774, 798,
  816, 822, 837, 840, 858, 867, 879, 891, 906, 912, 926, 936, 959, 972, 985, 989, 1008, 1011, 1019, 1023, 1034, 1043,
  1065, 1085, 1087, 1090, 1096, 1102, 1110, 1117, 1129, 1150, 1160, 1173, 1179, 1186, 1194, 1199, 1208, 1216, 1221,
  1231, 1249, 1278, 1302, 1312, 1332, 1356, 1365, 1372, 1379, 1385, 1386, 1392, 1401, 1408, 1410, 1435, 1455, 1473,
  1475,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1476 }, (_, i) => i);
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
