const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 10, 15, 46, 63, 73, 76, 81, 84, 95, 104, 107, 110, 124, 134, 145, 159, 168, 193, 198, 202, 203, 206, 233, 265, 276,
  282, 299, 312, 327, 351, 359, 368, 369, 394, 397, 400, 414, 435, 440, 453, 471, 474, 489, 496, 510, 513, 522, 540,
  551, 552, 558, 566, 596, 622, 630, 636, 654, 671, 678, 684, 693, 701, 711, 720, 726, 744, 748, 776, 807, 809,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 810 }, (_, i) => i);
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
