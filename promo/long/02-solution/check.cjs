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
      [2, 48000, 16, 19584000],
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
      const hints = new Set(),
        people = new Set(),
        comparisons = new Set();
      const visible = (id) => el(id).style.display !== "none" && +el(id).style.opacity > 0.18;
      const within = (node, n) => {
        const r = node.getBoundingClientRect();
        if (r.left < -0.1 || r.right > 1080.1 || r.top < -0.1 || r.bottom > 1920.1)
          throw Error("Текст вне кадра " + n + " " + node.textContent);
      };
      const flow = [
        [23.45, 34.59],
        [38.17, 53.76],
        [77.85, 90],
      ];
      const pos = flow.map(() => -Infinity);
      for (let n = 0; n < 3060; n++) {
        frame(n);
        if (!layers.some(visible)) throw Error("Нет сцены " + n);
        if (visible("note") && visible("recipient")) throw Error("Две подписи " + n);
        if (visible("clock") && n > 205) throw Error("Лишние часы " + n);
        for (const [id, group] of [
          ["note", hints],
          ["recipient", people],
          ["bag", null],
        ]) {
          if (!visible(id)) continue;
          within(el(id), n);
          if (el(id).textContent.includes("?")) throw Error("Вопрос " + n);
          if (group) group.add(el(id).textContent);
        }
        if (visible("duet")) {
          comparisons.add(qs("#duet h1").textContent);
          for (const c of el("duet").children) within(c, n);
        }
        if (n >= 2965 && (!visible("benefit") || !visible("confirmation"))) throw Error("Финал " + n);
        for (const [k, [start, end]] of flow.entries()) {
          if (n < start * 30 || n > end * 30) continue;
          const matrix = new DOMMatrix(el("device").style.transform),
            focus = 422 - matrix.f / matrix.a;
          if (focus + 0.01 < pos[k]) throw Error("Камера вернулась наверх " + n);
          pos[k] = focus;
        }
      }
      const cases = [
        [5.7, "clock"],
        [10.8, "channel"],
        [11.75, "shop"],
        [17.8, "shopScroll"],
        [18.2, "target"],
        [21.8, "target"],
        [23.6, "bread"],
        [25.1, "swipe"],
        [26.3, "crumb"],
        [27.7, "details"],
        [29.6, "whole"],
        [34.3, "added"],
        [36, "cart"],
        [38.8, "checkout"],
        [40.3, "geoSearch"],
        [42.2, "geoMap"],
        [44.5, "geoDetails"],
        [46, "address"],
        [47.6, "slot"],
        [50.6, "cash"],
        [55.1, "done"],
        [59.2, "duet"],
        [59.2, "previous"],
        [63, "homeOrder"],
        [65.8, "push"],
        [68.3, "receipt"],
        [71, "peer"],
        [72.3, "copyReceipt"],
        [75.4, "order"],
        [82, "placed"],
        [86.9, "total"],
        [89.6, "accepted"],
        [91.2, "copyConfirmation"],
        [93.6, "confirmation"],
        [94.1, "bag"],
        [96.4, "automatic"],
        [101.9, "benefit"],
      ];
      for (const [t, id] of cases) {
        frame(Math.round(t * 30));
        if (!visible(id)) throw Error(id + " " + t);
      }
      return [hints.size, people.size, comparisons.size, cases.length];
    });
    assert.deepEqual(info, [22, 4, 3, 37]);
    console.log(
      "3 060 кадров, 22 пояснения, 4 подписи ролей, 3 сцены с двумя телефонами, 37 состояний и 3 прохода сверху вниз. Обе дорожки по 102 с.",
    );
  } finally {
    await b.close();
  }
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
