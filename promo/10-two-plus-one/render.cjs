const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 6, 17, 26, 30, 35, 42, 46, 59, 60, 66, 72, 78, 86, 90, 104, 120, 138,
  147, 150, 151, 153, 158, 163, 165, 168, 175, 187, 193, 204, 207, 212, 219, 222, 229, 230,
  240, 246, 251, 254, 261, 266, 272, 275, 277, 287, 297, 298, 303, 314, 318, 321, 327, 338,
  345, 348, 350, 361, 383, 391, 397, 400, 401, 409, 420, 427, 432, 435, 440, 448, 454, 462,
  476, 479, 481, 487, 499, 503, 515, 525, 528, 529, 537, 540, 552, 554, 564, 568, 570, 575,
  576, 589, 590, 594, 597, 611, 612, 615, 619, 628, 636, 639, 643, 648, 652, 657, 660, 665,
  677, 686, 709, 722, 739, 744, 745, 746, 747, 751, 759, 766, 774, 789, 798, 812, 819, 826,
  834, 840, 855, 881, 890, 899, 900, 906, 914, 915, 918, 923, 924, 940, 957, 980, 989,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 990 }, (_, i) => i);
  let closing;
  for (const n of frames) {
    await page.evaluate((n) => frame(n), n);
    const img = n >= 924 && closing ? closing : await page.screenshot({ type: "png", timeout: 30000 });
    if (n >= 924) closing = img;
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
