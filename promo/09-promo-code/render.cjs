const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 4, 10, 12, 18, 20, 27, 30, 33, 35, 36, 40, 42, 50, 53, 54, 60, 63, 66, 69, 70, 78, 80, 87, 90, 95, 96, 100,
  102, 108, 110, 111, 116, 120, 121, 126, 130, 132, 136, 139, 140, 142, 146, 150, 151, 156, 160, 162, 170, 173,
  175, 179, 180, 186, 190, 198, 200, 205, 208, 210, 216, 220, 229, 230, 235, 240, 246, 250, 255, 260, 264, 266,
  270, 277, 280, 282, 286, 290, 294, 299, 300, 306, 310, 320, 321, 328, 330, 340, 347, 350, 360, 369, 370, 371,
  380, 384, 390, 395, 396, 400, 402, 408, 410, 412, 414, 417, 420, 430, 438, 440, 448, 450, 451, 459, 460, 462,
  467, 470, 474, 480, 489, 490, 492, 500, 510, 519, 520, 522, 530, 534, 540, 546, 550, 552, 558, 560, 568, 570,
  580, 590, 593, 600, 605, 606, 610, 612, 620, 621, 628, 629, 630, 640, 650, 660, 670, 678, 680, 690, 694, 695,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 696 }, (_, i) => i);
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
