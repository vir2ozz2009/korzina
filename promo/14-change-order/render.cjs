const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 12, 31, 32, 33, 59, 60, 65, 72, 85, 87, 98, 105, 120, 123, 132, 149, 155, 161, 162, 169, 177, 186, 190, 204, 228, 231, 236, 240, 248, 253, 264, 270, 273, 282, 294, 301, 303, 310, 324, 330, 336, 342, 350, 357, 365, 366, 367, 369, 380, 390, 397, 405, 406, 430, 455, 458, 465, 476, 480, 496, 504, 510, 516, 522, 529, 537, 545, 546, 552, 567, 570, 585, 615, 633, 635];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 636 }, (_, i) => i);
  for (const n of frames) {
    await page.evaluate((n) => frame(n), n);
    const img = await page.screenshot({ type: "png", timeout: 30000 });
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
