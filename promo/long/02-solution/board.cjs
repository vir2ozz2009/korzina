// Берём по одному устойчивому кадру в пределах каждой секунды.
const sharp = require("sharp"),
  fs = require("fs");
const index = Array.from(
  { length: 102 },
  (_, j) =>
    j * 30 +
    ({
      2: 9,
      6: 6,
      10: 21,
      11: 27,
      14: 4,
      16: 6,
      19: 7,
      22: 9,
      23: 25,
      24: 21,
      25: 5,
      26: 8,
      27: 22,
      28: 17,
      29: 19,
      31: 24,
      32: 26,
      33: 11,
      34: 12,
      35: 23,
      37: 6,
      38: 16,
      39: 26,
      40: 14,
      41: 24,
      42: 26,
      43: 26,
      44: 26,
      45: 25,
      46: 12,
      47: 19,
      48: 23,
      49: 20,
      50: 26,
      51: 18,
      52: 23,
      53: 12,
      54: 24,
      55: 5,
      56: 27,
      57: 9,
      58: 18,
      60: 6,
      61: 12,
      62: 22,
      64: 7,
      66: 8,
      67: 22,
      69: 6,
      70: 27,
      71: 17,
      72: 16,
      73: 27,
      75: 5,
      77: 2,
      78: 16,
      79: 9,
      80: 27,
      81: 26,
      82: 9,
      83: 26,
      85: 7,
      86: 23,
      88: 6,
      90: 24,
      91: 17,
      92: 25,
      93: 23,
      95: 2,
      96: 17,
      98: 4,
      101: 29,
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
          `<svg width="360" height="52" xmlns="http://www.w3.org/2000/svg"><rect width="7" height="21" x="1" y="18" rx="3" fill="#ff335f"/><text x="22" y="36" font-size="23" font-weight="600" font-family="Arial,sans-serif" fill="white">${stamp}</text><text x="355" y="35" text-anchor="end" font-size="19" font-family="Arial,sans-serif" fill="#bdbbc2">${String(i + 1).padStart(2, "0")} / 102</text></svg>`,
        );
        images.push({ input: tag, left: x, top: y });
        i++;
        k = 0;
      }
    }
  }
  if (i !== 102 || k) throw Error("Expected 102 frames, received " + i);
  const endcard = Buffer.from(
    `<svg width="738" height="640" xmlns="http://www.w3.org/2000/svg"><rect width="738" height="640" rx="34" fill="#242328"/><g font-family="Arial,sans-serif" fill="#fff"><rect x="48" y="55" width="61" height="8" rx="4" fill="#ff335f"/><text x="46" y="124" font-size="47" font-weight="bold">Korzina</text><text x="690" y="118" text-anchor="end" font-size="25" fill="#ff8099">PROMO-LONG-02</text><text x="45" y="256" font-size="78" font-weight="bold">Решение</text><text x="48" y="320" font-size="32" fill="#fbd981">Монтаж 3 · 01:42</text><g font-size="27" fill="#dddddf"><text x="48" y="429">00:11   Витрина и карточка товара</text><text x="48" y="475">00:35   Корзина и оформление</text><text x="48" y="521">00:56   Два сценария покупки</text><text x="48" y="567">01:05   Уведомления и приём заказа</text></g></g></svg>`,
  );
  images.push({ input: endcard, left: gap + 6 * (w + gap), top: 12 * (h + label) + label });
  await sharp({
    create: {
      width: (w + gap) * cols + gap,
      height: 13 * (h + label) + gap,
      channels: 3,
      background: "#18181c",
    },
  })
    .composite(images)
    .png({ compressionLevel: 8 })
    .toFile("out/Korzina-Long-02-v3-Storyboard.png");
}
render().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
