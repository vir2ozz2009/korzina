const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 6, 15, 28, 45, 64, 68, 72, 78, 87, 92, 115, 132, 142, 168, 190, 208, 228, 230, 238, 242, 255, 284, 291, 298, 300,
  302, 303, 313, 314, 321, 324, 332, 338, 342, 365, 366, 368, 372, 378, 379, 382, 412, 414, 416, 420, 428, 436, 438,
  443, 452, 458, 464, 468, 472, 473, 488, 498, 505, 530, 532, 562, 579, 580, 586, 590, 599, 606, 616, 625, 630, 640,
  654, 681, 701, 714, 738, 756, 762, 777, 780, 798, 807, 831, 852, 866, 876, 899, 912, 925, 948, 954, 976, 990, 1014,
  1020, 1030, 1034, 1041, 1042, 1054, 1058, 1064, 1069, 1070, 1090, 1098, 1120, 1122, 1138, 1142, 1152, 1176, 1183,
  1190, 1197, 1205, 1206, 1212, 1220, 1221, 1228, 1230, 1248, 1255, 1270, 1275, 1293, 1295,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1296 }, (_, i) => i);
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
