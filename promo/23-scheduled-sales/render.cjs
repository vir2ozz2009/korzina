const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 18, 19, 21, 27, 33, 39, 49, 55, 60, 72, 75, 77, 81, 84, 90, 96, 99, 108, 111, 115, 117, 120, 126, 132, 144, 150, 165, 174, 180, 186, 195, 210, 227, 241, 248, 252, 258, 267, 279, 282, 284, 285, 302, 306, 318, 323, 342, 351, 358, 366, 372, 378, 379, 381, 389, 390, 399, 405, 412, 420, 424, 432, 438, 444, 450, 456, 461, 465, 472, 474, 479, 480, 484, 489, 492, 497, 507, 517, 523, 528, 534, 540, 546, 552, 553, 555, 564, 580, 582, 584, 585, 599, 600, 603, 615, 623, 630, 636, 642, 645, 650, 659, 665, 666, 672, 685, 690, 709, 720, 737, 750, 755];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 756 }, (_, i) => i);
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
