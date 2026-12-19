const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 6, 12, 18, 26, 29, 30, 38, 42, 46, 59, 60, 66, 72, 78, 81, 87, 92, 104, 109, 115, 121, 132, 135, 137, 145, 151,
  158, 167, 168, 171, 177, 183, 191, 204, 208, 210, 212, 216, 230, 234, 237, 252, 255, 259, 264, 270, 276, 279, 285,
  290, 297, 300, 305, 310, 315, 317, 325, 326, 336, 349, 360, 374, 381, 384, 385, 386, 387, 388, 389, 392, 395, 399,
  402, 406, 408, 414, 415, 429, 438, 448, 456, 459, 465, 470, 475, 480, 489, 495, 501, 506, 521, 534, 539, 540, 543,
  546, 555, 558, 563, 564, 570, 580, 600, 620, 629,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 630 }, (_, i) => i);
  let closing;
  for (const n of frames) {
    await page.evaluate((n) => frame(n), n);
    const img = n >= 564 && closing ? closing : await page.screenshot({ type: "png", timeout: 30000 });
    if (n >= 564) closing = img;
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
