const assert = require("node:assert/strict");
const studio = require("./studio.cjs");
studio(async (page) => {
  const info = await page.evaluate(() => {
    const $ = (q) => document.querySelector(q),
      box = (q) => $(q).getBoundingClientRect();
    const alpha = (q) => Number(getComputedStyle($(q)).opacity);
    const verify = (ok, label, i) => {
      if (!ok) throw Error(label + " at frame " + i);
    };
    const visible = (q) => {
      const r = box(q);
      return r.left >= 0 && r.top >= 0 && r.right <= 1080 && r.bottom <= 1920 && r.width > 0;
    };
    const near = (x, y) => Math.abs(x - y) < 0.12;
    const counts = { frames: 0, botCaption: 0, siteCaption: 0, pair: 0, tap: 0, card: 0 };
    const expected = ["Заказ оформлен", "Заказ принят", "Курьер в пути"];
    for (const [n, status] of expected.entries()) {
      verify(
        $("#n" + n).textContent.includes(status) && $("#n" + n).textContent.includes("№1042"),
        "status " + status,
        0,
      );
    }
    for (const [q, lines] of [
      ["#title", 2],
      ["#end span", 1],
      ["#end .cta", 1],
      ["#contacts div", 1],
      ["#contacts div+div", 1],
    ]) {
      const node = $(q),
        range = document.createRange();
      range.selectNodeContents(node);
      if (q === "#title") verify(near(box(q).height, 2 * 112 * 1.21), "two-line opener", 0);
      else
        verify(
          node.scrollWidth <= node.clientWidth + 1 &&
            (q.startsWith("#contacts") ? node.offsetHeight <= 90 : node.offsetHeight <= 145),
          "one line " + q,
          0,
        );
    }
    for (let i = 0; i < 696; i++) {
      frame(i);
      counts.frames++;
      verify(i < 576 === (getComputedStyle($("#scene")).display !== "none"), "scene", i);
      verify((i > 3 && i < 33) === alpha("#title") > 1e-5, "title timing", i);
      if (i < 36) verify(visible("#title") && visible("#title span"), "safe title", i);
      if (i >= 36 && i < 138) {
        for (const [n, k] of [45, 69, 93].entries()) {
          verify(i >= k === (getComputedStyle($("#n" + n)).visibility === "visible"), "notice " + n, i);
          if (i >= k + 11) verify(visible("#n" + n), "safe alert " + n, i);
        }
      }
      if ($("#ring")) {
        const r = box("#ring"),
          n = box("#n2");
        verify(
          i >= 138 && i < 146 && r.x > n.x && r.right < n.right && r.top >= n.top && r.bottom < n.bottom,
          "tap bounds",
          i,
        );
        counts.tap++;
      }
      if (i === 138) verify(near(box("#ring").width, 120), "tap size", i);
      if (i === 141) verify(getComputedStyle($("#chat")).visibility === "hidden", "tap latency", i);
      if (i === 142) verify(getComputedStyle($("#chat")).visibility === "visible", "chat opens", i);
      if (i >= 152 && i < 276) verify(visible("#message"), "chat in frame", i);
      const first = i > 186 && i < 264,
        second = i > 306 && i < 366;
      verify(alpha("#pa") > 0 === (first || second), "tip times", i);
      if (first || second) {
        const r = box("#pa"),
          origin = box(first ? "#card" : "#url");
        verify(visible("#pa") && origin.top - r.bottom <= 40 && origin.top - r.bottom >= 22, "tip distance", i);
        verify($("#pa span").textContent === (first ? "Бот вашего магазина" : "Ваш сайт"), "tip copy", i);
        if (first) counts.botCaption++;
        else counts.siteCaption++;
      }
      for (const [from, to, id] of [
        [201, 249, "#start"],
        [321, 351, "#web"],
        [435, 465, "#seller"],
      ]) {
        if (i >= from && i <= to) verify(near(box(id).height, 2400), "zoom x1.6", i);
      }
      for (const [from, to, id] of [
        [0, 186, "#start"],
        [264, 276, "#start"],
        [288, 306, "#web"],
        [366, 396, "#web"],
        [408, 420, "#seller"],
        [480, 575, "#seller"],
      ]) {
        if (i >= from && i <= to) verify(near(box(id).height, 1500) && near(box(id).top, 300), "base phone", i);
      }
      if (i >= 288 && i <= 396) verify(visible("#url"), "url", i);
      const contactPair = i > 486 && i < 576;
      verify(alpha("#contacts") > 0 === contactPair, "contact times", i);
      if (contactPair) {
        counts.pair++;
        verify(!alpha("#pa") && visible("#contacts div") && visible("#contacts div+div"), "contact bounds", i);
      }
      if (i >= 498 && i < 576) verify(box("#contacts div+div").bottom < box("#seller").top, "contact spacing", i);
      if (i >= 576) {
        counts.card++;
        for (const [id, at] of [
          [".logo", 576],
          ["strong", 582],
          ["span", 591],
          [".cta", 600],
        ]) {
          const q = "#end " + id;
          verify(alpha(q) === +(i >= at) && visible(q), "end " + id, i);
        }
      }
    }
    return counts;
  });
  assert.equal(info.card, 120);
  assert.equal(info.tap, 8);
  const [order, bot] = await Promise.all(
    ["order", "bot"].map(async (name) => {
      const frame = page.frames().find((f) => f.url().endsWith("/" + name + ".html"));
      return frame.evaluate(() => ({
        text: document.body.innerText,
        images: [...document.images].every((im) => im.naturalWidth > 0),
        secret: !!document.querySelector("input,textarea,form,script"),
      }));
    }),
  );
  for (const word of ["Заказ №1042", "Передан курьеру", "ул. Садовая, 12", "Хлеб на закваске", "Круассан", "450"])
    assert.ok(order.text.includes(word), word);
  assert.ok(order.images && bot.text.includes("Бот подключён · @marina_lavka_bot"));
  assert.ok(!order.secret && !bot.secret);
  console.log(info, "Order, bot and all cue checks passed");
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
