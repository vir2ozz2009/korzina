const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 9, 16, 22, 26, 29, 50, 77, 112, 125, 136, 144, 156, 158, 166, 175, 192, 209, 220, 227, 235, 246, 254, 283, 312, 325, 338, 347, 354, 356, 360, 366, 375, 383, 387, 398, 413, 418, 427, 435, 441, 456, 462, 463, 469, 475, 477, 502, 514, 524, 538, 547, 556, 565, 571, 585, 591, 593, 594, 598, 605, 624, 652, 667, 678, 685, 687, 688, 692, 696, 700, 709, 715, 719, 728, 740, 747, 748, 751, 754, 756, 764, 778, 781, 785, 793, 800, 817, 825, 829, 832, 835, 840, 846, 855, 858, 875, 885, 899, 900, 906, 911, 915, 924, 938, 946, 978, 989];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 990 }, (_, i) => i);
  for (const n of frames) {
    await page.evaluate((n) => frame(n), n);
    const img = await page.screenshot({ type: "png", timeout: 40000 });
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
