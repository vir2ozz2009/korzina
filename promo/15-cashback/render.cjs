const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 2, 4, 7, 10, 17, 20, 40, 43, 50, 52, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 70, 74, 75, 76, 83, 84, 92, 95, 101, 102, 111, 112, 114, 123, 126, 138, 139, 146, 162, 166, 169, 171, 174, 180, 186, 190, 192, 193, 207, 226, 231, 243, 257, 258, 275, 276, 297, 300, 301, 303, 318, 336, 350, 359, 381, 393, 402, 408, 411, 421, 432, 441, 449, 453, 456, 459, 464, 498, 499, 501, 516, 529, 531, 537, 562, 587, 603, 617, 618, 621, 624, 632, 636, 640, 649, 658, 663, 669, 672, 678, 688, 693, 696, 714, 746, 759, 761];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 762 }, (_, i) => i);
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
