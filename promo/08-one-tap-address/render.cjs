const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 3, 4, 10, 12, 16, 20, 25, 27, 30, 32, 34, 35, 36, 40, 42, 44, 48, 50, 51, 54, 55, 57, 58, 59, 60, 63, 65, 69,
  70, 72, 75, 78, 80, 83, 84, 89, 90, 91, 94, 97, 100, 102, 105, 107, 110, 111, 120, 122, 125, 126, 127, 128, 129,
  130, 131, 132, 133, 134, 135, 138, 139, 140, 142, 144, 149, 150, 160, 164, 170, 175, 180, 190, 193, 195, 200,
  209, 210, 212, 215, 216, 217, 220, 221, 228, 230, 236, 239, 240, 242, 244, 246, 248, 249, 250, 251, 252, 253,
  258, 260, 261, 263, 264, 265, 268, 269, 270, 272, 275, 279, 280, 290, 300, 310, 311, 317, 320, 330, 333, 338,
  340, 342, 345, 347, 348, 350, 354, 360, 365, 370, 374, 378, 380, 388, 390, 399, 400, 401, 405, 408, 409, 410,
  420, 425, 430, 431, 432, 434, 435, 436, 440, 441, 444, 446, 447, 450, 457, 459, 460, 461, 462, 466, 470, 471,
  473, 474, 476, 480, 486, 490, 492, 493, 500, 509, 510, 511, 512, 513, 514, 516, 519, 520, 530, 539, 540, 545,
  546, 547, 550, 551, 552, 560, 561, 567, 569, 570, 571, 580, 583, 590, 595, 600, 610, 613, 620, 630, 633, 635,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 636 }, (_, i) => i);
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
