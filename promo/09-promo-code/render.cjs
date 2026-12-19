const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 29, 48, 78, 101, 112, 132, 137, 156, 158, 182, 200, 231, 236, 257, 264, 292, 323, 332, 351, 354, 367, 378,
  412, 420, 441, 449, 454, 502, 511, 517, 556, 579, 586, 626, 646, 665, 694, 738, 765, 777, 798, 828, 864, 870,
  888, 893, 921, 948, 954, 981, 990, 994, 1014, 1048, 1068, 1090, 1132, 1137, 1163, 1168, 1172, 1184, 1196, 1216,
  1248, 1263, 1272, 1296, 1318, 1348, 1361,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1362 }, (_, i) => i);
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
