const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 6, 15, 28, 45, 64, 68, 72, 75, 78, 87, 92, 101, 107, 115, 123, 132, 142, 155, 168, 190, 199, 208, 215, 221, 228,
  235, 240, 242, 247, 254, 261, 264, 272, 278, 282, 306, 308, 312, 318, 322, 345, 354, 356, 368, 375, 395, 403, 415,
  420, 423, 430, 444, 457, 471, 491, 504, 528, 531, 546, 552, 561, 567, 570, 575, 588, 591, 597, 605, 621, 633, 642,
  645, 656, 666, 669, 689, 702, 705, 715, 738, 744, 753, 766, 780, 783, 789, 795, 804, 810, 820, 832, 844, 854, 885,
  899, 910, 917, 925, 931, 935, 936, 942, 951, 960, 978, 1000, 1023, 1025,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1026 }, (_, i) => i);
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
