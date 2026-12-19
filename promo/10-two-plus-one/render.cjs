const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 6, 17, 26, 35, 46, 59, 60, 72, 78, 85, 86, 90, 104, 138, 148, 149, 150, 153, 163, 187, 204, 219, 222, 229, 230,
  246, 251, 272, 287, 297, 298, 303, 318, 345, 348, 361, 383, 397, 400, 409, 427, 432, 447, 462, 476, 479, 491, 499,
  503, 510, 514, 525, 553, 569, 578, 579, 580, 581, 582, 585, 589, 594, 596, 603, 613, 635, 643, 654, 659, 662, 668,
  674, 687, 692, 695, 710, 713, 717, 734, 737, 748, 755, 758, 763, 784, 825, 838, 841, 842, 843, 844, 845, 849, 864,
  890, 897, 908, 924, 938, 945, 979, 997, 998, 1004, 1013, 1018, 1022, 1042, 1068, 1087,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1088 }, (_, i) => i);
  let closing;
  for (const n of frames) {
    await page.evaluate((n) => frame(n), n);
    const img = n >= 1022 && closing ? closing : await page.screenshot({ type: "png", timeout: 30000 });
    if (n >= 1022) closing = img;
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
