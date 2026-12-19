const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 19, 50, 77, 96, 99, 104, 111, 136, 164, 191, 201, 208, 218, 231, 252, 275, 292, 305, 308, 311, 324, 327, 330, 347, 366, 373, 384, 407, 437, 444, 447, 470, 476, 501, 506, 522, 543, 563, 585, 605, 607, 610, 618, 624, 649, 673, 697, 708, 726, 737, 748, 761, 770, 775, 789, 797, 826, 857, 858, 860, 865, 873, 880, 885, 891, 900, 920, 946, 948, 954, 960, 978, 1006, 1014, 1020, 1026, 1037, 1047, 1050, 1057, 1092, 1095, 1104, 1114, 1135, 1157, 1175, 1176, 1182, 1188, 1194, 1203, 1212, 1218, 1245, 1274, 1277];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1278 }, (_, i) => i);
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
