const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 8, 10, 17, 18, 26, 35, 36, 45, 46, 48, 57, 60, 72, 73, 80, 96, 100, 103, 105, 108, 114, 120, 124, 126, 141, 165, 177, 191, 192, 209, 231, 234, 235, 237, 252, 270, 284, 293, 315, 327, 336, 342, 355, 366, 375, 383, 387, 390, 393, 398, 432, 433, 435, 450, 465, 471, 496, 521, 537, 551, 552, 558, 566, 570, 574, 583, 592, 597, 603, 606, 612, 627, 630, 648, 680, 693, 695];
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
