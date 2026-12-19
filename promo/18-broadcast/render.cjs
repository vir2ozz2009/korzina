const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 20, 33, 36, 39, 53, 65, 83, 84, 87, 95, 116, 135, 138, 159, 166, 175, 190, 215, 218, 230, 234, 239, 240, 252, 255,
  295, 318, 323, 330, 334, 347, 372, 375, 383, 384, 396, 415, 423, 442, 450, 456, 462, 465, 478, 497, 504, 510, 528,
  535, 558, 561, 589, 617, 621, 629, 630, 636, 645, 651, 654, 677, 709, 719,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 720 }, (_, i) => i);
  // A slight gradient drift is the only motion on holds. Refresh it every 4 frames.
  const holds = [
    [0, 7],
    [8, 14],
    [15, 26],
    [27, 32],
    [43, 46],
    [51, 62],
    [65, 76],
    [78, 83],
    [95, 97],
    [102, 113],
    [116, 127],
    [129, 134],
    [146, 167],
    [181, 221],
    [240, 251],
    [260, 264],
    [265, 269],
    [318, 319],
    [326, 329],
    [338, 365],
    [381, 383],
    [438, 449],
    [470, 503],
    [518, 521],
    [534, 557],
    [566, 620],
    [621, 629],
  ];
  let img;
  let previous = -1;
  for (const n of frames) {
    const still = holds.find(([a, b]) => n >= a && n <= b);
    const key = n >= 654 ? 654 : still ? still[0] + 4 * Math.floor((n - still[0]) / 4) : n;
    if (previous !== key) {
      await page.evaluate((k) => frame(k), key);
      img = await page.screenshot({ type: "png", timeout: 30000 });
      previous = key;
    }
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
