const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 22, 30, 42, 47, 55, 60, 76, 90, 105, 120, 122, 125, 143, 150, 164, 178, 180, 192, 206, 210, 212, 227, 232, 240,
  246, 249, 251, 259, 270, 279, 283, 300, 306, 313, 319, 321, 330, 341, 343, 347, 354, 360, 373, 376, 390, 393, 396,
  409, 411, 420, 434, 439, 450, 466, 480, 498, 505, 510, 523, 534, 540, 552, 568, 570, 574, 589, 600, 603, 618, 630,
  636, 649, 660, 666, 677, 690, 694, 715, 720, 731, 739, 750, 758, 759, 761, 780, 790, 793, 799, 810, 812, 829, 840,
  845, 851, 852, 858, 867, 869, 870, 876, 891, 900, 917, 930, 940, 941,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 942 }, (_, i) => i);
  const cdp = await page.context().newCDPSession(page);
  let img;
  for (const n of frames) {
    const changed = await page.evaluate((n) => {
      frame(n);
      const tree = document.body.innerHTML;
      if (tree === window.lastFrame) return false;
      window.lastFrame = tree;
      return true;
    }, n);
    if (changed) {
      const capture = await cdp.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
      img = Buffer.from(capture.data, "base64");
    }
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
