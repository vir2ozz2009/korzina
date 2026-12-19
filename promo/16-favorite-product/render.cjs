const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 12, 18, 33, 36, 45, 50, 64, 71, 90, 101, 114, 119, 122, 126, 132, 141, 149, 162, 165, 186, 188, 195, 202, 214, 233,
  236, 247, 255, 275, 286, 295, 300, 303, 310, 323, 339, 351, 353, 376, 380, 384, 407, 408, 411, 426, 437, 448, 451,
  455, 468, 477, 482, 501, 506, 514, 522, 525, 531, 536, 542, 549, 569, 582, 588, 595, 618, 624, 633, 645, 646, 660,
  666, 677, 683, 687, 695, 696, 702, 711, 715, 720, 738, 760, 783, 785,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 786 }, (_, i) => i);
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
