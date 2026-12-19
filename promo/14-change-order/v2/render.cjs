const fs = require("node:fs"),
  { once } = require("node:events"),
  studio = require("./studio.cjs");
const checks = [0,4,12,16,18,28,45,48,75,91,96,101,108,111,116,138,144,147,151,158,177,180,189,192,193,194,203,219,235,238,251,265,268,273,279,293,298,302,307,312,315,316,325,344,350,373,379,382,390,399,404,412,418,425,429,447,476,484,486,496,501,507,512,527,540,548,551,557,562,577,589,607,609,612,616,621,630,642,648,676,679,690,693,699,705,711,715,724,739,740,762,768,795,797,810,813,819,824,839,854,880,882,902,905,911,918,922,933,946,955,960,966,975,978,984,990,1005,1035,1049];
studio(async (page) => {
  const test = process.argv.includes("--proof"),
    specific = process.argv
      .slice(2)
      .filter((k) => /^\d+$/.test(k))
      .map(Number);
  const frames = specific.length ? specific : test ? checks : Array.from({ length: 1050 }, (_, i) => i);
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
