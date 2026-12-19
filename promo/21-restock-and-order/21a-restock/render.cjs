const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 4, 13, 15, 24, 30, 45, 46, 51, 54, 58, 60, 75, 78, 90, 105, 110, 115, 120, 135, 141, 150, 165, 172, 174,
  176, 177, 180, 195, 196, 210, 225, 237, 240, 249, 252, 255, 264, 270, 276, 283, 285, 300, 310, 311, 314,
  315, 322, 330, 345, 352, 360, 372, 375, 390, 403, 405, 420, 422, 435, 447, 450, 459, 465, 468, 476, 478,
  480, 489, 492, 495, 503, 510, 525, 536, 540, 555, 561, 570, 573, 585, 588, 591, 594, 600, 606, 615, 622,
  630, 645, 648, 651, 660, 675, 678, 690, 705, 706, 708, 714, 720, 723, 729, 732, 735, 750, 765, 780, 790,
  795, 797,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 798 }, (_, i) => i);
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
