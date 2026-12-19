const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  5, 119, 166, 259, 322, 525, 0, 3, 9, 12, 19, 42, 46, 60, 66, 72, 76, 79, 80, 94, 97, 100, 106, 111, 115, 116,
  121, 125, 128, 132, 142, 144, 151, 157, 159, 164, 177, 187, 197, 202, 212, 223, 224, 243, 246, 255, 265, 270,
  287, 296, 298, 303, 316, 328, 334, 337, 340, 348, 359, 363, 372, 380, 389, 398, 407, 409, 410, 419, 427, 431,
  434, 446, 453, 457, 464, 481, 488, 508, 520, 526, 529, 539, 543, 555, 564, 578, 588, 590, 613, 623, 639, 650,
  653, 661, 667, 681, 682, 691, 696, 699, 710, 714, 720, 733, 737, 758, 762, 785,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 786 }, (_, i) => i);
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
