// Берём по одному устойчивому кадру в пределах каждой секунды.
const sharp = require("sharp"),
  fs = require("fs");
const index = Array.from(
  { length: 60 },
  (_, j) =>
    30 * j +
    [
      20, 14, 12, 24, 18, 11, 19, 20, 24, 8, 18, 18, 14, 18, 24, 8, 12, 25, 15, 6, 20, 14, 9, 13, 17, 12, 21,
      12, 15, 25, 24, 7, 10, 14, 6, 21, 20, 13, 25, 13, 21, 15, 21, 10, 10, 19, 24, 12, 6, 23, 8, 21, 6, 25,
      12, 19, 11, 19, 14, 21,
    ][j],
);
if (process.argv.includes("--filter")) {
  console.log("select='" + index.map((n) => "eq(n," + n + ")").join("+") + "'");
  process.exit(0);
}
const local = process.argv.includes("--local");
if (index.some((n, i) => Math.floor(n / 30) !== i)) throw Error("Shot outside second");
const w = 360,
  h = 640,
  cols = 6,
  gap = 18,
  label = 52;
async function render() {
  const images = [];
  let size = 1080 * 1920 * (local ? 1.5 : 3),
    buf = Buffer.alloc(size),
    k = 0,
    i = 0;
  for await (const body of process.stdin) {
    let p = 0;
    while (p < body.length) {
      const d = Math.min(size - k, body.length - p);
      body.copy(buf, k, p, p + d);
      p += d;
      k += d;
      if (k === size) {
        let n = index[i],
          x = gap + (i % cols) * (w + gap),
          y = ((i / cols) | 0) * (h + label);
        let picture = local
          ? require(process.env.YUV_CONVERTER)(buf)
          : sharp(buf, { raw: { width: 1080, height: 1920, channels: 3 } });
        const thumb = await picture.resize(w).png().toBuffer();
        images.push({ input: thumb, left: x, top: y + label });
        const stamp = String(Math.floor(n / 30)).padStart(2, "0");
        let tag = Buffer.from(
          `<svg width="360" height="52" xmlns="http://www.w3.org/2000/svg"><rect width="7" height="21" x="1" y="18" rx="3" fill="#ff335f"/><text x="22" y="36" font-size="23" font-weight="600" font-family="Arial,sans-serif" fill="white">00:${stamp}</text><text x="355" y="35" text-anchor="end" font-size="19" font-family="Arial,sans-serif" fill="#bdbbc2">${String(i + 1).padStart(2, "0")} / 60</text></svg>`,
        );
        images.push({ input: tag, left: x, top: y });
        i++;
        k = 0;
      }
    }
  }
  if (i !== 60 || k) throw Error("Expected 60 frames, received " + i);
  await sharp({
    create: {
      width: (w + gap) * cols + gap,
      height: 10 * (h + label) + gap,
      channels: 3,
      background: "#18181c",
    },
  })
    .composite(images)
    .png({ compressionLevel: 8 })
    .toFile("out/Korzina-Long-02-Storyboard.png");
}
render().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
