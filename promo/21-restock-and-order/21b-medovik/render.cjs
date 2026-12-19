const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 21, 44, 80, 105, 109, 112, 143, 167, 193, 222, 257, 269, 272, 288, 329, 353, 383, 409, 410, 413, 438, 467, 486, 490, 493, 531, 565, 588, 614, 621, 624, 640, 661, 664, 667, 696, 726, 742, 745, 756, 787, 818, 819, 822, 854, 881, 908, 923, 924, 948, 950, 979, 1000, 1013];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1014 }, (_, i) => i);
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
