const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 22, 45, 73, 109, 135, 156, 199, 219, 222, 253, 274, 277, 280, 304, 307, 344, 373, 376, 400, 425, 470, 505, 533, 536, 554, 596, 619, 650, 674, 677, 705, 732, 754, 757, 797, 814, 857, 885, 888, 910, 928, 931, 949, 972, 1006, 1009, 1037, 1069, 1090, 1111, 1121, 1122, 1146, 1156, 1179, 1205, 1211];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1212 }, (_, i) => i);
  for (const n of frames) {
    await page.evaluate((n) => frame(n), n);
    const img = await page.screenshot({ type: "png", timeout: 60000 });
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
