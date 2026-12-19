const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 6, 12, 18, 24, 30, 36, 40, 45, 51, 57, 60, 74, 84, 86, 89, 90, 92, 93, 95, 96, 101, 105, 110, 120, 127,
  134, 135, 138, 143, 150, 166, 178, 180, 195, 203, 211, 220, 223, 225, 236, 239, 247, 258, 261, 269, 276,
  280, 282, 285, 290, 295, 297, 299, 302, 305, 308, 309, 314, 319, 327, 340, 352, 365, 372, 374, 375, 384,
  389, 401, 412, 413, 416, 420, 423, 426, 432, 435, 446, 450, 465, 472, 480, 489, 499, 504, 509, 510, 516,
  525, 533, 534, 540, 550, 555, 570, 583, 599,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 600 }, (_, i) => i);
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
