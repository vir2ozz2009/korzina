const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 12, 16, 30, 33, 55, 78, 83, 90, 94, 107, 132, 135, 143, 146, 156, 171, 175, 183, 198, 202, 210, 213, 216, 219, 222,
  226, 230, 238, 257, 264, 269, 270, 273, 285, 288, 294, 295, 318, 321, 349, 377, 381, 389, 390, 396, 405, 411, 414,
  437, 469, 479,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 480 }, (_, i) => i);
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
