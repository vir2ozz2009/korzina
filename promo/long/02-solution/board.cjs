// Берём по одному устойчивому кадру в пределах каждой секунды.
const sharp = require("sharp"),
  fs = require("fs");
const index = Array.from(
  { length: 95 },
  (_, j) =>
    30 * j +
    ({
      2: 9,
      6: 5,
      10: 12,
      11: 25,
      13: 13,
      14: 22,
      17: 19,
      19: 7,
      20: 25,
      21: 15,
      22: 28,
      23: 16,
      24: 7,
      26: 4,
      28: 24,
      30: 14,
      31: 28,
      33: 12,
      34: 28,
      35: 25,
      36: 19,
      39: 6,
      40: 10,
      41: 14,
      42: 18,
      43: 23,
      44: 14,
      45: 20,
      46: 27,
      48: 6,
      49: 22,
      52: 9,
      53: 24,
      54: 10,
      55: 22,
      57: 9,
      58: 16,
      60: 4,
      61: 14,
      63: 7,
      66: 12,
      67: 25,
      70: 6,
      71: 26,
      73: 7,
      74: 29,
      77: 12,
      78: 20,
      79: 6,
      80: 18,
      83: 2,
      84: 10,
      85: 5,
      86: 6,
      87: 5,
      88: 21,
      89: 6,
      90: 14,
      91: 3,
      92: 20,
      93: 20,
      94: 26,
    }[j] ?? 16),
);
if (process.argv.includes("--filter")) {
  console.log("select='" + index.map((n) => "eq(n," + n + ")").join("+") + "'");
  process.exit(0);
}
const local = process.argv.includes("--local");
if (index.some((n, i) => Math.floor(n / 30) !== i)) throw Error("Shot outside second");
const w = 360,
  h = 640,
  cols = 8,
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
        const stamp =
          String(Math.floor(n / 1800)).padStart(2, "0") +
          ":" +
          String(Math.floor(n / 30) % 60).padStart(2, "0");
        let tag = Buffer.from(
          `<svg width="360" height="52" xmlns="http://www.w3.org/2000/svg"><rect width="7" height="21" x="1" y="18" rx="3" fill="#ff335f"/><text x="22" y="36" font-size="23" font-weight="600" font-family="Arial,sans-serif" fill="white">${stamp}</text><text x="355" y="35" text-anchor="end" font-size="19" font-family="Arial,sans-serif" fill="#bdbbc2">${String(i + 1).padStart(2, "0")} / 95</text></svg>`,
        );
        images.push({ input: tag, left: x, top: y });
        i++;
        k = 0;
      }
    }
  }
  if (i !== 95 || k) throw Error("Expected 95 frames, received " + i);
  const endcard = Buffer.from(
    `<svg width="360" height="640" xmlns="http://www.w3.org/2000/svg"><rect width="360" height="640" fill="#23232b" rx="32"/><rect x="38" y="64" width="46" height="7" rx="3" fill="#ff335f"/><g font-family="Arial,sans-serif" fill="white"><text x="37" y="125" font-size="35" font-weight="bold">Korzina</text><text x="37" y="284" font-size="20" fill="#ff7898">PROMO-LONG-02</text><text x="36" y="342" font-size="50" font-weight="bold">Решение</text><text x="37" y="401" font-size="22" fill="#dedce4">Версия 2 · 01:35</text><text x="37" y="566" font-size="20" fill="#dedce4">1080 × 1920 · 30 fps</text></g></svg>`,
  );
  images.push({ input: endcard, left: gap + 7 * (w + gap), top: 11 * (h + label) + label });
  await sharp({
    create: {
      width: (w + gap) * cols + gap,
      height: 12 * (h + label) + gap,
      channels: 3,
      background: "#18181c",
    },
  })
    .composite(images)
    .png({ compressionLevel: 8 })
    .toFile("out/Korzina-Long-02-v2-Storyboard.png");
}
render().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
