const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 22, 45, 86, 105, 135, 165, 183, 198, 232, 255, 285, 288, 315, 344, 347, 365, 368, 390, 409, 438, 449, 450, 452, 495, 525, 555, 582, 608, 611, 645, 671, 674, 705, 731, 751, 772, 809, 812, 838, 857, 885, 888, 915, 946, 949, 977, 1010, 1035, 1066, 1069, 1088, 1118, 1135, 1166, 1185, 1215, 1251, 1254, 1275, 1297, 1300, 1335, 1364, 1367, 1395, 1425, 1441, 1452, 1476, 1485, 1515, 1540, 1541];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1542 }, (_, i) => i);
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
