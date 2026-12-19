const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  568, 603, 0, 12, 24, 36, 39, 48, 55, 70, 72, 87, 96, 99, 109, 120, 126, 144, 162, 163, 168, 177, 192, 196, 216, 225,
  239, 240, 257, 264, 272, 276, 282, 288, 299, 300, 312, 318, 319, 330, 336, 349, 360, 363, 373, 376, 384, 393, 396,
  408, 409, 411, 421, 432, 439, 456, 466, 470, 480, 498, 501, 504, 512, 523, 528, 534, 540, 546, 552, 558, 567, 576,
  589, 600, 611, 618, 624, 636, 642, 648, 655, 672, 680, 696, 710, 720, 726, 741, 744, 746, 760, 765, 768, 780, 785,
  786, 792, 801, 802, 810, 816, 830, 840, 852, 864, 875,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 876 }, (_, i) => i);
  for (const n of frames) {
    await page.evaluate((n) => frame(n), n);
    const img = await page.screenshot({ type: "png", timeout: 45000 });
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
