const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [
  0, 16, 54, 71, 102, 124, 172, 182, 201, 227, 237, 252, 275, 288, 313, 353, 366, 411, 436, 469, 479, 507, 524, 556,
  583, 608, 633, 657, 664, 695, 711, 745, 762, 775, 796, 811, 853, 880, 904, 937, 954, 972, 999, 1029, 1058, 1070, 1095,
  1129, 1155, 1159,
];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1160 }, (_, i) => i);
  let img, prev;
  for (const n of frames) {
    // Pause frames share a PNG only when all scene transforms and states match.
    const key = await page.evaluate((n) => {
      frame(n);
      return Array.from(document.querySelectorAll("[style],#pa span"))
        .map((e) => e.style.cssText + (e.id === "pa" ? e.textContent : ""))
        .join("|");
    }, n);
    if (key !== prev) img = await page.screenshot({ type: "png", timeout: 40000 });
    prev = key;
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
