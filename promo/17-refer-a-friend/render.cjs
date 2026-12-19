const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 14, 30, 46, 60, 63, 74, 80, 86, 90, 114, 120, 126, 129, 150, 162, 165, 180, 194, 198, 210, 220, 222, 240, 246, 270,
  277, 300, 314, 330, 340, 360, 369, 378, 390, 411, 417, 420, 438, 450, 452, 453, 466, 480, 492, 508, 509, 510, 528,
  533, 540, 545, 556, 570, 574, 595, 600, 614, 622, 630, 641, 660, 664, 686, 690, 699, 706, 709, 720, 724, 734, 750,
  766, 780, 784, 793, 810, 814, 818, 832, 840, 841, 854, 870, 873, 882, 889, 891, 900, 903, 906, 919, 930, 939, 947,
  960, 964, 971, 990, 996, 1002, 1020, 1028, 1030, 1050, 1051, 1055, 1074, 1080, 1089, 1098, 1101, 1110, 1128, 1140,
  1159, 1163,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1164 }, (_, i) => i);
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
