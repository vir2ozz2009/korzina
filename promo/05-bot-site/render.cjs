const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 4, 9, 10, 13, 19, 20, 27, 30, 32, 36, 40, 44, 45, 46, 50, 51, 53, 60, 68, 69, 70, 72, 80, 90, 93, 96, 100, 102,
  110, 115, 120, 126, 130, 138, 139, 140, 141, 147, 150, 153, 160, 170, 171, 180, 185, 186, 190, 192, 200, 201, 207,
  210, 220, 228, 230, 240, 249, 250, 255, 257, 260, 264, 270, 275, 297, 280, 281, 288, 290, 300, 306, 310, 318, 320,
  321, 330, 340, 342, 346, 350, 353, 360, 366, 367, 370, 371, 376, 380, 381, 390, 392, 396, 418, 400, 408, 410, 417,
  420, 430, 435, 440, 447, 450, 460, 464, 465, 470, 479, 480, 486, 490, 491, 496, 500, 506, 510, 520, 529, 530, 540,
  550, 557, 560, 570, 575, 576, 580, 582, 590, 591, 600, 610, 612, 620, 630, 640, 648, 650, 660, 670, 677, 680, 690,
  694, 695,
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
