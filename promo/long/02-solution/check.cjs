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
      [2, 48000, 16, 18240000],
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
        rolesFound = new Set(),
        badges = new Set(),
        visible = (id) => el(id).style.display !== "none" && +el(id).style.opacity > 0.2;
      for (let n = 0; n < 2850; n++) {
        frame(n);
        if (!layers.some(visible)) throw Error("Нет сцены " + n);
        if (visible("question") && visible("note")) throw Error("Две подсказки " + n);
        for (let [id, set] of [
          ["question", q],
          ["note", hints],
          ["recipient", rolesFound],
          ["bag", badges],
        ]) {
          if (!visible(id)) continue;
          const r = el(id).getBoundingClientRect();
          set.add(el(id).textContent);
          if (r.left < 0 || r.right > 1080 || r.top < 0 || r.bottom > 1920)
            throw Error("Подсказка вне кадра " + n);
        }
        if (n >= 2810 && (!visible("bag") || !visible("confirmation"))) throw Error("Финал " + n);
      }
      const cases = [
        [4.7, "clock"],
        [8.6, "channel"],
        [11.7, "shop"],
        [15.2, "memory"],
        [18.3, "answers"],
        [22.8, "shopScroll"],
        [25.5, "bread"],
        [27.4, "crumb"],
        [31.5, "details"],
        [35.1, "whole"],
        [36.8, "added"],
        [38, "cart"],
        [40.3, "checkout"],
        [41.4, "addresses"],
        [43.2, "address"],
        [47.1, "slot"],
        [50.2, "cash"],
        [54, "done"],
        [56.6, "lost"],
        [59, "bag"],
        [62, "automatic"],
        [65.1, "benefit"],
        [68.6, "receipt"],
        [72.2, "homeOrder"],
        [75.9, "push"],
        [78.4, "busy"],
        [81.4, "order"],
        [84.2, "placed"],
        [88.3, "total"],
        [90.2, "accepted"],
        [92.3, "confirmation"],
        [94, "bag"],
      ];
      for (const [time, id] of cases) {
        frame(Math.round(time * 30));
        if (!visible(id)) throw Error(id + " " + time);
      }
      return [q.size, hints.size, rolesFound.size, badges.size, cases.length];
    });
    assert.deepEqual(info, [9, 8, 4, 3, 32]);
    console.log(
      "2850 кадров, 9 вопросов с ответами, 8 подсказок, 4 обозначения ролей, 3 итога, 32 контрольных состояния. Обе дорожки по 95 с.",
    );
  } finally {
    await b.close();
  }
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
