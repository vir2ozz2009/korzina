const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 22, 45, 88, 105, 135, 165, 187, 221, 251, 285, 309, 312, 345, 368, 371, 389, 392, 414, 445, 469, 497, 500, 534, 565, 577, 615, 649, 674, 677, 705, 737, 740, 765, 796, 817, 837, 863, 875, 878, 915, 951, 954, 985, 1012, 1015, 1048, 1075, 1095, 1132, 1135, 1158, 1170, 1184, 1229, 1255, 1275, 1317, 1320, 1335, 1363, 1366, 1396, 1430, 1433, 1468, 1485, 1502, 1518, 1542, 1549, 1575, 1606, 1607];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1608 }, (_, i) => i);
  const session = await page.context().newCDPSession(page);
  for (const n of frames) {
    await page.evaluate((n) => frame(n), n);
    const shot = await session.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: !test && !checks.includes(n) });
    const img = Buffer.from(shot.data, "base64");
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
