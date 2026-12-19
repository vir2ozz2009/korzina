const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 19, 51, 79, 96, 99, 103, 108, 114, 121, 127, 142, 151, 159, 164, 175, 176, 182, 190, 202, 223, 229, 231, 239, 246, 253, 260, 263, 279, 282, 284, 285, 304, 317, 321, 324, 355, 388, 399, 402, 425, 443, 461, 471, 484, 497, 529, 561, 562, 565, 570, 579, 584, 590, 605, 618, 649, 661, 673, 681, 693, 702, 711, 725, 726, 743, 746, 772, 803, 812, 815, 824, 828, 834, 840, 847, 852, 863, 894, 903, 909, 915, 928, 950, 969, 975, 981, 987, 1002, 1005, 1019, 1041, 1047, 1050, 1056, 1059, 1077, 1098, 1128, 1131, 1137, 1143, 1149, 1158, 1161, 1167, 1188, 1219, 1230, 1232];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1233 }, (_, i) => i);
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
