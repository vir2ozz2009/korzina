const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 15, 46, 63, 110, 134, 168, 206, 233, 265, 299, 327, 340, 380, 405, 438, 450, 465, 502, 525, 533, 556, 574, 615,
  640, 679, 709, 743, 776, 800, 815, 853, 885, 895, 924, 956, 987, 993, 1019, 1046, 1078, 1098, 1130, 1169, 1185, 1215,
  1240, 1260, 1277, 1308, 1349,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1350 }, (_, i) => i);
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
