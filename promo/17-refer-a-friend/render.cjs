const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 15, 18, 21, 27, 30, 36, 45, 54, 55, 57, 60, 72, 75, 84, 90, 103, 105, 114, 120, 135, 138, 148, 150, 153, 162, 165,
  171, 180, 181, 185, 189, 195, 205, 208, 210, 217, 225, 236, 240, 253, 255, 270, 277, 282, 285, 289, 300, 304, 315,
  326, 327, 330, 344, 345, 360, 365, 372, 375, 390, 396, 405, 409, 420, 421, 423, 435, 450, 456, 459, 460, 465, 480,
  492, 493, 495, 506, 510, 520, 525, 540, 545, 546, 552, 555, 561, 567, 569, 570, 585, 590, 600, 614, 615, 630, 633,
  635,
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
    const img = await page.screenshot({ type: "png", timeout: 40000 });
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
