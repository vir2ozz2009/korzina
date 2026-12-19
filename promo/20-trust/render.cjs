const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 3, 8, 9, 14, 18, 24, 28, 32, 36, 42, 50, 51, 56, 65, 66, 67, 69, 70, 73, 79, 80, 84, 90, 98, 105, 112, 113, 121, 126, 128, 130, 132, 138, 140, 144, 154, 155, 168, 182, 188, 196, 209, 210, 213, 219, 222, 224, 225, 228, 232, 234, 235, 236, 237, 238, 240, 243, 245, 246, 252, 257, 262, 264, 266, 267, 269, 270, 272, 273, 275, 279, 282, 287, 289, 295, 296, 301, 306, 313, 314, 315, 318, 324, 334, 341, 342, 343, 344, 345, 350, 354, 356, 357, 361, 373, 380, 391, 396, 400, 410, 411, 418, 420, 426, 432, 440, 443, 444, 447, 454, 455, 456, 457, 459, 467, 468, 475, 482, 483, 493, 496, 510, 513, 522, 524, 527, 528, 538, 539, 540, 545, 546, 547, 552, 554, 555, 563, 564, 566, 576, 580, 594, 608, 619, 622, 629];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 630 }, (_, i) => i);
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
