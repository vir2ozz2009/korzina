const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 3, 8, 9, 11, 12, 22, 23, 33, 44, 47, 55, 59, 60, 63, 66, 74, 77, 88, 99, 110, 111, 114, 121, 126, 132, 143, 154,
  160, 165, 176, 187, 191, 192, 193, 194, 195, 198, 205, 206, 209, 220, 227, 228, 229, 230, 231, 234, 241, 242, 245,
  253, 257, 264, 275, 281, 282, 284, 285, 286, 287, 288, 291, 297, 302, 303, 305, 306, 308, 309, 312, 319, 323, 324,
  327, 329, 330, 333, 340, 341, 344, 347, 348, 350, 351, 352, 354, 363, 365, 366, 368, 369, 372, 374, 383, 384, 385,
  386, 387, 390, 396, 401, 402, 404, 405, 407, 408, 418, 425, 426, 428, 429, 432, 436, 440, 443, 444, 447, 449, 450,
  451, 453, 455, 456, 459, 462, 465, 466, 467, 468, 469, 471, 473, 474, 477, 481, 482, 484, 485, 495, 503, 506, 517,
  526, 528, 539, 545, 546, 548, 549, 550, 551, 552, 555, 561, 572, 579, 583, 593, 594, 597, 599, 600, 603, 604, 605,
  607, 611, 612, 615, 616, 618, 626, 627, 630, 632, 633, 635, 636, 638, 639, 641, 642, 645, 649, 653, 659, 660, 663,
  671, 677, 682, 693, 704, 713, 715, 725,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 726 }, (_, i) => i);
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
