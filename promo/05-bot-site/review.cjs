const studio = require("./studio.cjs");
const fs = require("node:fs");
const assert = require("node:assert/strict");
studio(async (page) => {
  const proof = await page.evaluate(() => {
    const r = (q) => document.querySelector(q).getBoundingClientRect();
    const alpha = (q) => Number(getComputedStyle(document.querySelector(q)).opacity);
    const near = (a, b) => Math.abs(a - b) < 0.15;
    const fits = (q) => {
      const b = r(q);
      return b.left >= 0 && b.right <= 1080 && b.top >= 0 && b.bottom <= 1920 && b.width > 0;
    };
    let n = 0;
    const check = (ok, key) => {
      if (!ok) throw new Error(key + " at frame " + n);
    };
    const counters = { title: 0, captions: [0, 0, 0], alerts: [0, 0], touches: [], finish: 0 };
    check(document.querySelectorAll(".phone").length === 1, "single phone");
    const taps = [
      [324, "#begin div"],
      [360, "#welcome .action"],
      [384, "bread"],
      [409, "#basket"],
      [425, "checkout"],
      [720, "croissant"],
      [736, "#basket"],
      [752, "checkout"],
    ];
    const order = el("orderNote").textContent;
    check(
      order.includes("Заказ №1042") && order.includes("290 ₽") && order.includes("Заказ оформлен"),
      "order message",
    );
    for (n = 0; n < 966; n++) {
      frame(n);
      const name = el("nameText").innerText;
      if (n >= 87 && n < 174) check(name === "Лавка у Марины", "name");
      if (n < 45) check(!name, "empty name");
      if (n === 36) check(near(r("#name").width, 840) && near(r("#name").top, 808), "initial card");
      if (n === 107) check(near(r("#name").width / 840, 1.04), "name accepted");
      if (n >= 186 && n < 240) {
        check(fits("#appCard") && fits("#siteCard"), "address cards");
        check(sel("#appCard .address").textContent.replace("____________", "") === "@marina_lavka_bot", "bot name");
        check(sel("#siteCard .address").textContent.replace("______", "") === "marina.korzina.app", "domain");
        for (const row of rows) {
          check(row.querySelector(".slot b").style.color === "rgb(255, 51, 95)", "accent");
          check(row.querySelector("i").style.opacity === "0", "placeholders gone");
        }
      }
      if (n === 159)
        check(
          [...document.querySelectorAll(".glyph")].filter((o) => o.style.display !== "none").length === 15,
          "letter paths",
        );
      if (n < 246) check(!alpha("#device"), "opening has no device");
      if (n >= 591 && n < 603) check(fits("#appCard") && fits("#siteCard") && !alpha("#device"), "return to cards");
      if ((n >= 306 && n <= 576) || (n >= 636 && n < 876)) {
        check(near(r(".phone").height, 1500) && near(r(".phone").top, 300) && alpha("#device") === 1, "phone");
      }
      check(alpha("#title") > 0.00001 === (n > 3 && n < 33), "opening time");
      if (alpha("#title") > 0) {
        counters.title++;
        check(fits("#title span") && near(r("#title").height, 2 * 1.21 * 112), "title width");
      }
      if (n === 312) check(fits("#chat header") && fits("#begin div"), "start");
      if (n === 336) check(fits("#welcome") && sel("#welcome .action").textContent === "Открыть витрину", "welcome");
      if (n === 375 || n === 636)
        check(fits("#stock") && near(r("#stock").top, r(".glass").top + 88 * scale), "storefront");
      if (n === 387 || n === 723) check(fits(n === 387 ? "#sum290" : "#sum160"), "cart total");
      if (n === 456) check(fits("#orderNote"), "order note");
      if (n === 636) check(sel("#webBar").textContent === "marina.korzina.app", "browser address");
      for (const [id, start, end] of [
        ["cart1042", 412, 428],
        ["cart1043", 739, 755],
        ["done1042", 428, 468],
        ["done1043", 755, 786],
      ]) {
        const item = el(id);
        check(item.naturalWidth === 780 && item.naturalHeight === 1480, "asset " + id);
        check((item.style.display === "block") === (n >= start && n < end), "cut " + id);
      }
      if (n >= 786 && n < 876) check(fits("#stock") && !r("#sum160").width, "back to storefront");
      for (const [at, q] of taps) {
        if (n !== at) continue;
        const b = r("#ring"),
          g = r(".glass"),
          cx = b.x + b.width / 2,
          cy = b.y + b.height / 2;
        check(near(b.width, 120) && near(alpha("#ring"), 0.6), "touch");
        if (q.startsWith("#")) {
          const dest = r(q);
          check(cx > dest.x && cx < dest.right && cy > dest.y && cy < dest.bottom, "tap " + q);
        } else {
          const dest = q === "checkout" ? [195, 786] : [q === "bread" ? 159 : 348, 573];
          check(near(cx, g.x + scale * dest[0]) && near(cy, g.y + scale * dest[1]), q);
        }
        counters.touches.push(at);
      }
      const hints = [
        [186, 234, "#siteCard", "Ваше название в адресе"],
        [474, 522, "#orderNote", "Бот работает за вас"],
        [666, 714, "#webBar", "Сайт тоже принимает заказы"],
      ];
      const k = hints.findIndex(([a, b]) => n > a && n < b);
      check(alpha("#pa") > 0 === (k !== -1), "caption time");
      if (k !== -1) {
        counters.captions[k]++;
        const tip = r("#pa"),
          target = r(hints[k][2]),
          gap = k ? target.top - tip.bottom : tip.top - target.bottom;
        check(fits("#pa") && gap >= 22 && gap <= 40 && sel("#pa span").textContent === hints[k][3], "caption geometry");
        if (k === 1) check(r("#welcome").bottom < tip.top, "greeting not obscured");
      }
      const a = n > 498 && n < 564,
        b = n > 792 && n < 858;
      check(alpha("#sellerAlert") > 0 === (a || b), "notice time");
      if (a || b) {
        counters.alerts[+b]++;
        check(
          sel("#sellerAlert span").textContent ===
            (b ? "Вам: новый заказ №1043 · 160 ₽" : "Вам: новый заказ №1042 · 290 ₽"),
          "notice text",
        );
        if ((n >= 510 && n <= 552) || (n >= 804 && n <= 846))
          check(
            fits("#sellerAlert") && r("#sellerAlert").bottom < r("#mobile").top && near(r("#sellerAlert").width, 966),
            "raised seller notice",
          );
      }
      check((alpha("#end") === 1) === n >= 876, "final timing");
      if (n >= 876) {
        counters.finish++;
        for (const [id, at] of [
          [".logo", 876],
          ["strong", 882],
          ["span", 891],
          [".cta", 900],
        ]) {
          const q = "#end " + id;
          check(alpha(q) === +(n >= at) && fits(q), "end item " + id);
        }
      }
    }
    return counters;
  });
  assert.equal(proof.finish, 90);
  assert.equal(proof.touches.length, 8);
  const score = fs.readFileSync("music.py", "utf8");
  assert.ok(score.includes("TAPS = [" + proof.touches.join(", ") + "]"));
  assert.ok(score.includes("NOTICES = [456, 498, 792]"));
  console.log("966 frames checked", proof);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
