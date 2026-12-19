const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 3, 8, 9, 14, 18, 24, 28, 32, 36, 42, 50, 51, 56, 65, 66, 67, 69, 70, 73, 79, 80, 84, 90, 98, 105, 112, 113, 121, 126, 128, 130, 132, 138, 140, 144, 154, 155, 168, 182, 188, 196, 209, 210, 213, 219, 222, 224, 225, 228, 232, 234, 235, 236, 237, 238, 240, 243, 245, 246, 252, 256, 266, 268, 280, 285, 294, 303, 308, 318, 322, 329, 330, 336, 342, 350, 353, 354, 357, 364, 365, 366, 367, 369, 377, 378, 385, 392, 393, 403, 406, 420, 423, 432, 434, 437, 438, 448, 449, 450, 455, 456, 457, 462, 464, 465, 473, 474, 476, 486, 490, 504, 518, 529, 532, 539];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 540 }, (_, i) => i);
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
