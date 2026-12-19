const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 4, 13, 20, 26, 27, 32, 36, 39, 45, 52, 57, 65, 78, 83, 87, 91, 102, 104, 106, 107, 112, 117, 126, 130, 133, 138,
  143, 144, 151, 156, 158, 164, 168, 169, 174, 180, 182, 186, 193, 195, 208, 215, 221, 234, 235, 240, 246, 247, 249,
  252, 255, 258, 260, 261, 264, 273, 276, 282, 286, 287, 299, 306, 312, 318, 324, 325, 327, 336, 338, 349, 351, 359,
  360, 363, 364, 369, 375, 377, 380, 384, 387, 390, 403, 409, 412, 416, 418, 425, 428, 429, 432, 442, 443, 455, 456,
  462, 468, 471, 474, 481, 482, 491, 494, 498, 504, 507, 510, 520, 527, 533, 534, 546, 552, 554, 558, 559, 564, 570,
  572, 576, 579, 582, 585, 588, 596, 598, 603, 608, 611, 615, 618, 623, 624, 626, 633, 636, 637, 650, 652, 663, 666,
  673, 676, 687, 689, 702, 709, 714, 715, 720, 723, 728, 736, 739, 741, 745, 752, 754, 755, 762, 767, 772, 780, 786,
  792, 793, 794, 798, 804, 806, 819, 832, 836, 845, 846, 852, 858, 861, 864, 870, 871, 875, 876, 882, 884, 891, 897,
  898, 900, 910, 923, 929, 936, 948, 949, 962, 965,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 966 }, (_, i) => i);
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
