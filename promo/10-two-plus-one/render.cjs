const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 5, 6, 8, 11, 12, 13, 15, 17, 18, 21, 24, 26, 29, 30, 34, 36, 38, 42, 46, 48, 59, 60, 61, 65, 66, 68, 71, 72, 74,
  78, 81, 84, 85, 87, 92, 96, 104, 108, 110, 115, 120, 124, 129, 132, 135, 137, 144, 149, 156, 163, 167, 168, 171, 176,
  180, 181, 188, 191, 192, 198, 203, 204, 206, 208, 210, 212, 213, 215, 216, 218, 220, 224, 228, 230, 234, 237, 240,
  247, 252, 255, 259, 264, 270, 273, 276, 282, 288, 291, 296, 299, 300, 302, 306, 311, 312, 316, 321, 324, 326, 336,
  337, 339, 344, 348, 350, 354, 359, 360, 372, 375, 384, 396, 405, 408, 420, 432, 435, 444, 449, 450, 453, 455, 456,
  463, 465, 468, 470, 473, 474, 480, 492, 495, 504, 516, 528, 535, 539,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 540 }, (_, i) => i);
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
