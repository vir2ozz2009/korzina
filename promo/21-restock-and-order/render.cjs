const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 4, 15, 18, 26, 30, 32, 36, 45, 49, 60, 66, 69, 72, 73, 75, 84, 90, 105, 109, 120, 132, 135, 150, 156,
  165, 169, 180, 186, 193, 195, 203, 209, 210, 225, 240, 255, 270, 282, 285, 294, 300, 311, 315, 330, 336,
  342, 345, 351, 354, 357, 360, 369, 375, 381, 384, 390, 405, 407, 412, 420, 426, 427, 430, 431, 435, 438,
  448, 450, 456, 465, 480, 487, 492, 495, 498, 510, 519, 525, 540, 545, 546, 552, 555, 561, 567, 570, 583,
  585, 600, 613, 615, 630, 634, 635,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 636 }, (_, i) => i);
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
