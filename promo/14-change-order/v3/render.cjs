const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0, 27, 45, 75, 116, 144, 177, 194, 235, 251, 293, 315, 344, 373, 379, 386, 392, 398, 406, 416, 436, 458, 477, 479, 506, 532, 555, 567, 596, 615, 623, 642, 671, 684, 703, 733, 759, 765, 772, 780, 793, 801, 824, 844, 861, 865, 894, 926, 953, 960, 978, 988, 1007, 1023, 1030, 1038, 1044, 1067, 1086, 1097, 1110, 1137, 1155, 1185, 1199];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1200 }, (_, i) => i);
  const cdp=await page.context().newCDPSession(page);
  for (const n of frames) {
    await page.evaluate((n) => frame(n), n);
    const {data}=await cdp.send("Page.captureScreenshot",{format:"png",optimizeForSpeed:true});
    const img=Buffer.from(data,"base64");
    if (test || checks.includes(n)) fs.writeFileSync("frames/p" + n + ".png", img);
    if (!test && !process.stdout.write(img)) await once(process.stdout, "drain");
    if (n % 60 === 59) console.error(n + 1);
  }
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
