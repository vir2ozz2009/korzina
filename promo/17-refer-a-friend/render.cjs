const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 14, 30, 46, 60, 63, 74, 80, 86, 90, 114, 120, 126, 129, 150, 162, 165, 180, 194, 198, 210, 220, 222, 240, 246, 270,
  277, 285, 300, 306, 314, 330, 340, 360, 369, 378, 390, 405, 420, 427, 429, 450, 464, 468, 480, 488, 506, 510, 513,
  517, 522, 525, 528, 540, 547, 570, 573, 580, 582, 585, 588, 600, 610, 618, 621, 628, 630, 636, 645, 651, 660, 661,
  664, 673, 683, 690, 691, 708, 720, 738, 750, 764, 780, 782, 786, 795, 804, 809, 810, 816, 825, 834, 837, 840, 856,
  870, 889, 899,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 900 }, (_, i) => i);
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
