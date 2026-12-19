const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 3, 6, 12, 15, 21, 23, 24, 30, 36, 42, 45, 54, 56, 60, 73, 75, 89, 90, 94, 105, 109, 117, 120, 124, 126, 135, 136,
  146, 148, 150, 152, 165, 167, 174, 180, 181, 188, 191, 195, 199, 203, 209, 210, 211, 223, 225, 233, 240, 247, 252,
  255, 262, 270, 276, 282, 285, 290, 294, 300, 302, 309, 315, 317, 320, 330, 334, 345, 349, 354, 360, 370, 375, 381,
  390, 396, 402, 405, 413, 414, 420, 429, 431, 435, 444, 450, 456, 460, 465, 470, 474, 480, 485, 493, 495, 498, 510,
  515, 522, 525, 528, 540, 541, 545, 546, 552, 555, 561, 562, 569, 570, 582, 583, 585, 600, 612, 615, 630, 633, 635,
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
