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
        roleOrder = [];
      let comparisons = 0,
        inComparison = false;
      const orderNumber = /№\s*1042(?!\d)/;
      const rolesByName = [
        ["Анна", "покупатель"],
        ["Марина", "продавец"],
      ];
      const visible = (id) => el(id).style.display !== "none" && +el(id).style.opacity > 0.18;
      const within = (node, n) => {
        const r = node.getBoundingClientRect();
        if (r.left < -0.1 || r.right > 1080.1 || r.top < -0.1 || r.bottom > 1920.1)
          throw Error("Текст вне кадра " + n + " " + node.textContent);
      };
      const flow = [
        [23.45, 34.59, "device"],
        [38.17, 52.65, "device"],
        [77.85, 89.58, "merchant"],
      ];
      const pos = flow.map(() => -Infinity);
      for (let n = 0; n < 3060; n++) {
        frame(n);
        if (!layers.some(visible)) throw Error("Нет сцены " + n);
        if (["geoMap", "geoDetails"].some((id) => el(id) && visible(id)))
          throw Error("Лишний экран после определения адреса " + n);
        const t = n / 30;
        const comparing = visible("duet") || visible("previous");
        if (comparing && (t < 54.21 || t >= 61.38)) throw Error("Лишний второй телефон на " + t);
        if (comparing && !inComparison) comparisons++;
        inComparison = comparing;
        if (visible("note") && visible("recipient")) {
          const a = el("note").getBoundingClientRect(),
            b = el("recipient").getBoundingClientRect();
          if (a.top < b.bottom && b.top < a.bottom) throw Error("Подписи пересекаются по высоте на " + t);
        }
        const switching = (t >= 69.8 && t <= 70.65) || (t >= 90 && t <= 90.8);
        if (t >= 62 && t <= 95 && !switching) {
          const [name, role] = rolesByName[t < 69.8 || t > 90.8 ? 0 : 1];
          const label = el("recipient").textContent;
          if (
            !visible("recipient") ||
            !label.includes(name) ||
            !label.toLowerCase().includes(role) ||
            !orderNumber.test(label)
          )
            throw Error("Не видны имя, роль или номер заказа на " + t + " (" + label + ")");
          if (roleOrder.at(-1) !== name) roleOrder.push(name);
        }
        if (visible("clock") && n > 205) throw Error("Лишние часы " + n);
        for (const id of ["note", "recipient"]) {
          if (!visible(id)) continue;
          within(el(id), n);
          if (el(id).textContent.includes("?")) throw Error("Вопрос " + n);
          if (id === "note") {
            const index = notes.findIndex(([from, to]) => from <= n / 30 && n / 30 < to);
            if (index < 0) throw Error("Подпись вне своего интервала " + n);
            hints.add(index);
          }
        }
        if (visible("duet")) {
          for (const c of el("duet").children) within(c, n);
        }
        if (n >= 2965 && (!visible("benefit") || !visible("confirmation"))) throw Error("Финал " + n);
        for (const [k, [start, end, phoneId]] of flow.entries()) {
          if (n < start * 30 || n > end * 30) continue;
          const matrix = new DOMMatrix(el(phoneId).style.transform),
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
        [40.86, "geoSearch"],
        [42.1, "address"],
        [44.8, "address"],
        [45.1, "slot"],
        [47.5, "cash"],
        [53.2, "done"],
        [59.2, "duet"],
        [59.2, "previous"],
        [62.8, "homeOrder"],
        [65.8, "push"],
        [68.3, "receipt"],
        [68.3, "receiptCard"],
        [72.3, "order"],
        [75.4, "order"],
        [82, "placed"],
        [86.9, "total"],
        [89.6, "accepted"],
        [91.6, "confirmation"],
        [93.6, "confirmation"],
        [92, "confirmationCard"],
        [96.4, "automatic"],
        [101.9, "benefit"],
      ];
      for (const [t, id] of cases) {
        frame(Math.round(t * 30));
        if (!visible(id)) throw Error(id + " " + t);
      }
      if (hints.size !== notes.length) throw Error("Показаны не все пояснения");
      const samples = [18, 21, 28.6, 30, 32, 36, 38.6, 40.4, 42.1, 45.7, 48, 50, 52];
      for (const t of samples) {
        frame(Math.round(t * 30));
        if (!visible("note") || !visible("emphasis")) throw Error("Нет подписи или рамки на " + t);
        const a = el("note").getBoundingClientRect(),
          b = el("emphasis").getBoundingClientRect();
        const dx = Math.max(a.left - b.right, b.left - a.right);
        const dy = Math.max(a.top - b.bottom, b.top - a.bottom);
        if (dx < 0 && dy < 0) throw Error("Подпись перекрывает рамку на " + t);
        const gap = Math.hypot(Math.max(0, dx), Math.max(0, dy));
        if (gap > 180) throw Error("Подпись далеко от рамки на " + t + " с (" + Math.round(gap) + " px)");
      }
      const brightness = (id) => {
        const match = getComputedStyle(el(id)).filter.match(/brightness\(([.0-9]+)(%?)\)/);
        return match ? Number(match[1]) / (match[2] ? 100 : 1) : 1;
      };
      for (const [t, bright, dim] of [
        [56.5, "previous", "device"],
        [59.5, "device", "previous"],
      ]) {
        frame(Math.round(t * 30));
        if (!visible("duet") || !visible("previous") || brightness(bright) < 0.9 || brightness(dim) >= 0.5)
          throw Error("Неверный акцент между телефонами на " + t);
        if (el("previous").getBoundingClientRect().left >= el("device").getBoundingClientRect().left)
          throw Error("Переписка должна быть слева на " + t);
      }
      // Отдельные корпуса телефонов движутся в противоположных переходах.
      for (const [screen, owner] of [
        ["receipt", "device"],
        ["order", "merchant"],
        ["confirmation", "device"],
      ]) {
        if (el(screen).closest(".phone") !== el(owner)) throw Error("Неверный телефон для " + screen);
      }
      const phoneBox = (id, t) => {
        const node = el(id),
          rect = node.getBoundingClientRect();
        const width = Math.max(0, Math.min(rect.right, 1080) - Math.max(0, rect.left));
        if (width > 1) {
          const style = getComputedStyle(node);
          if (
            style.visibility !== "visible" ||
            +style.opacity < 0.98 ||
            brightness(id) < 0.98 ||
            rect.bottom <= 0 ||
            rect.top >= 1920
          )
            throw Error("Телефон гаснет при смене получателя на " + t + " (" + id + ")");
        }
        return { left: rect.left, right: rect.right, cx: (rect.left + rect.right) / 2, width };
      };
      let fixedNumber;
      const checkNumber = (t) => {
        const number = qs("#recipient b");
        if (
          !visible("recipient") ||
          !number ||
          !orderNumber.test(number.textContent) ||
          +getComputedStyle(number).opacity < 0.98
        )
          throw Error("Пропал номер заказа при смене телефонов на " + t);
        const r = number.getBoundingClientRect();
        fixedNumber ??= r;
        if (
          !r.width ||
          !r.height ||
          Math.abs(r.left - fixedNumber.left) > 1 ||
          Math.abs(r.top - fixedNumber.top) > 1
        )
          throw Error("Номер заказа сдвинулся на " + t);
      };
      for (const [t, id] of [
        [69.4, "device"],
        [71.1, "merchant"],
        [89.5, "merchant"],
        [91.5, "device"],
      ]) {
        frame(Math.round(t * 30));
        const box = phoneBox(id, t);
        if (!box.width || Math.abs(box.cx - 540) > 1)
          throw Error("Телефон вне центра на " + t + " (" + id + ")");
        checkNumber(t);
      }
      for (const [from, mid, to, direction] of [
        [69.55, 70.19, 70.83, -1],
        [89.77, 90.41, 91.05, 1],
      ]) {
        const lastX = new Map();
        for (let n = Math.ceil(from * 30); n <= Math.floor(to * 30); n++) {
          frame(n);
          const t = n / 30;
          checkNumber(t);
          const anna = phoneBox("device", t),
            marina = phoneBox("merchant", t);
          if (
            n === Math.round(mid * 30) &&
            (anna.width < 40 || marina.width < 40 || anna.right > marina.left + 0.5)
          )
            throw Error(
              "В середине перехода телефоны должны быть раздельно, Анна слева, Марина справа на " + t,
            );
          if (Math.max(anna.width, marina.width) < 1) throw Error("Оба телефона пропали на " + t);
          for (const [id, box] of [
            ["device", anna],
            ["merchant", marina],
          ]) {
            if (box.width < 1) continue;
            if (lastX.has(id) && direction * (box.cx - lastX.get(id)) < -0.5)
              throw Error("Смена направления движения " + id + " на " + t);
            lastX.set(id, box.cx);
          }
        }
      }
      for (const [time, id] of [
        [68.3, "receiptCard"],
        [72.3, "orderCard"],
        [92, "confirmationCard"],
      ]) {
        frame(Math.round(time * 30));
        const heading = el(id).querySelector(".msg b")?.textContent || "";
        if (!visible(id) || !orderNumber.test(heading))
          throw Error("Нет заказа №1042 в " + id + " на " + time);
      }
      return {
        hints: hints.size,
        roleOrder,
        comparisons,
        cases: cases.length,
        gaps: samples.length,
      };
    });
    assert.deepEqual(info.roleOrder, ["Анна", "Марина", "Анна"]);
    assert.equal(info.comparisons, 1);
    console.log(
      `3 060 кадров, пояснений — ${info.hints}, проверок расстояния до рамки — ${info.gaps}. ` +
        `Проверены роли Анны и Марины, обе смены телефонов, положение №1042, одно сравнение, ${info.cases} состояний и 3 прохода сверху вниз. Обе дорожки по 102 с.`,
    );
  } finally {
    await b.close();
  }
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
