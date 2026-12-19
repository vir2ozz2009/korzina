const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 14, 26, 49, 55, 79, 84, 107, 119, 125, 135, 145, 168, 181, 206, 213, 221, 225, 233, 261, 275, 276, 280, 313, 317, 343, 351, 378, 385, 397, 417, 432, 440, 466, 495, 500, 511, 537, 548, 556, 568, 576, 589, 599, 605, 613, 621, 626, 648, 661, 664, 681, 702, 706, 709, 722, 734, 749, 752, 754, 773, 781, 790, 799, 804, 813, 819, 830, 854, 858, 861, 884, 895, 905, 915, 923, 946, 957, 965, 982, 1008, 1017, 1034, 1038, 1049, 1069, 1072, 1083, 1098, 1108, 1128, 1155, 1162, 1182, 1219, 1247, 1260, 1266, 1275, 1284, 1287, 1310, 1346, 1349];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1350 }, (_, i) => i);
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
