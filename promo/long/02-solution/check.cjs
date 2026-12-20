const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  path = require("node:path"),
  { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
async function verify() {
  for (const part of ["music", "effects"]) {
    const d = fs.readFileSync("audio/" + part + ".wav");
    assert.deepEqual(
      [d.readUInt16LE(22), d.readUInt32LE(24), d.readUInt16LE(34), d.readUInt32LE(40)],
      [2, 48000, 16, 11520000],
    );
  }
  const b = await chromium.launch({
    args: process.env.PROMO_SINGLE ? ["--single-process", "--disable-gpu"] : [],
  });
  try {
    const page = await b.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.goto(pathToFileURL(path.resolve("film.html")).href);
    const info = await page.evaluate(async () => {
      await Promise.all(Array.from(document.images, (i) => i.decode()));
      await document.fonts.ready;
      const q = new Set(),
        hints = new Set(),
        visible = (id) => el(id).style.display !== "none" && +el(id).style.opacity > 0.2;
      for (let n = 0; n < 1800; n++) {
        frame(n);
        if (!layers.some(visible)) throw Error("Нет сцены " + n);
        if (visible("question") && visible("note")) throw Error("Две подсказки " + n);
        for (let [id, set] of [
          ["question", q],
          ["note", hints],
        ]) {
          if (!visible(id)) continue;
          const r = el(id).getBoundingClientRect();
          set.add(el(id).textContent);
          if (r.left < 0 || r.right > 1080 || r.top < 0 || r.bottom > 1920)
            throw Error("Подсказка вне кадра " + n);
        }
        if (n >= 1715 && (!visible("outro") || visible("bag"))) throw Error("Финал " + n);
      }
      const cases = [
        [10.6, "greeting"],
        [11.5, "welcome"],
        [16.8, "crumb"],
        [21.8, "details"],
        [25.4, "whole"],
        [27.1, "added"],
        [28.4, "cart"],
        [30.9, "address"],
        [33.8, "slot"],
        [37.5, "cash"],
        [39, "done"],
        [41, "receipt"],
        [43, "inbox"],
        [45.8, "order"],
        [47.5, "placed"],
        [50, "total"],
        [51.6, "accepted"],
        [53.7, "confirmation"],
        [55.8, "bag"],
      ];
      for (const [time, id] of cases) {
        frame(Math.round(time * 30));
        if (!visible(id)) throw Error(id + " " + time);
      }
      return [q.size, hints.size, cases.length];
    });
    assert.deepEqual(info, [7, 3, 19]);
    console.log("1800 кадров, 7 вопросов, 3 подсказки, 19 контрольных состояний. Обе дорожки по 60 с.");
  } finally {
    await b.close();
  }
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
