const sharp = require("sharp");
const fs = require("node:fs");
const path = require("node:path");
(async () => {
  fs.mkdirSync("assets", { recursive: true });
  for (const [base, names] of [
    ["buyer", "hero start pick type1 type2 type3 type4 type5 type6 type7 confirm success"],
    ["seller", "s10 s20 sscope sproducts sgranola smilk spicks sexpand sscroll sconfig sweek sterm ssummary sactive"],
    ["home", "home"],
    ["cart", "cart"],
  ]) {
    for (const name of names.split(" ")) {
      const source = path.resolve(base, name + ".png");
      const img = sharp(source);
      const { width, height } = await img.metadata();
      if (width !== 1170 || height < 2315) throw Error(source + " " + width + "x" + height);
      await img.webp({ lossless: true }).toFile("assets/" + name + ".webp");
      console.log(name, width, height);
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
