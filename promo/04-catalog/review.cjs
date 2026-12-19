const studio = require("./studio.cjs"),
  fs = require("node:fs");
studio(async (page) => {
  const summary = await page.evaluate(() => {
    let rings = [],
      last = false,
      alerts = 0,
      titles = 0,
      rows = 0;
    const alpha = (o) => Number(getComputedStyle(o).opacity);
    for (let n = 0; n < 786; n++) {
      frame(n);
      function verify(ok, text) {
        if (!ok) throw Error("frame " + n + ": " + text);
      }
      const t = n / 30;
      verify(
        document.images.length > 0 && [...document.images].every((i) => i.naturalWidth > 0),
        "photography",
      );
      for (const phone of document.querySelectorAll(".phone")) {
        const m = new DOMMatrixReadOnly(phone.style.transform);
        verify(!m.b && !m.c && Math.abs(m.a - m.d) < 0.001, "rotation");
      }
      if (ring.isConnected && !last) {
        rings.push(t);
        const r = ring.getBoundingClientRect();
        verify(Math.abs(r.width - 120) < 0.1 && r.y > 0 && r.bottom < 1920, "tap");
      }
      last = ring.isConnected;
      if (n === 45)
        verify(
          [...document.querySelectorAll(".tile")].every((i) => alpha(i) === 1),
          "grid",
        );
      if (n === 122) verify(document.querySelectorAll(".chosen").length === 3, "gallery");
      if (n === 145)
        verify(
          [...form.querySelectorAll("[role=progressbar] span")].filter((e) => parseFloat(e.style.width) > 0)
            .length === 3,
          "uploads",
        );
      if (n === 162) verify(!root(form, "#cover").hidden && root(form, "#cover img").naturalWidth > 0, "cover");
      if (n === 216) verify(field.value === "Хлеб на закваске", "product");
      if (n === 294)
        verify(packs[0].innerText.includes("Целый") && packs[0].innerText.includes("290"), "first size");
      if (n === 330)
        verify(packs[1].innerText.includes("Половинка") && packs[1].innerText.includes("150"), "second size");
      if (n === 336) verify(getComputedStyle(root(packs[0], ".text-small")).visibility === "visible", "stock");
      if (n === 360) {
        const z = el("editor").getBoundingClientRect();
        verify(Math.abs(z.height - 2400) < 0.1, "zoom");
        for (const o of packs) {
          const b = o.getBoundingClientRect();
          verify(
            b.left * 1.6 * scale + el("form").getBoundingClientRect().x >= 0 &&
              b.right * 1.6 * scale + el("form").getBoundingClientRect().x <= 1080,
            "prices clipped",
          );
        }
      }
      if (n === 432) verify(alpha(el("book")) === 1, "workbook");
      if (t >= 15 && t < 17.6) {
        const count = changeRows.filter((o) => !o.hidden).length;
        verify(count >= rows && count <= rows + 1, "row sequence");
        rows = count;
      }
      if (t >= 17.6 && t < 19)
        verify(
          !root(table, "#done").hidden &&
            root(table, "#done h3").innerText.includes("Готово: добавлено 40, изменено 0"),
          "receipt",
        );
      if (alpha(el("pa")) > 0.001) {
        alerts++;
        verify(t >= 17.6 && t < 19, "callout timing");
        const a = el("pa").getBoundingClientRect();
        verify(a.left > 0 && a.right < 1080, "callout");
        const tip = el("table").getBoundingClientRect().y + scale * boxY - a.bottom;
        verify(tip >= 20 && tip < 41, "pointer");
      }
      if (n === 654) verify(el("page").style.transform === "translateY(-600px)", "shop scroll");
      if (alpha(el("title")) > 0.001) {
        verify(t > 22.1 && t < 23.2, "title timing");
        titles++;
        if (t > 22.25)
          verify(
            [...document.querySelectorAll(".phone")].every((o) => o.style.visibility === "hidden"),
            "clean background",
          );
      }
      verify(alpha(el("end")) === Number(n >= 696), "end card");
      if (n >= 720)
        verify(
          el("end").children.length === 3 && [...el("end").children].every((e) => alpha(e) === 1),
          "end copy",
        );
    }
    if (rows !== 40 || JSON.stringify(touches) !== JSON.stringify(rings) || !alerts || !titles)
      throw Error("timing");
    return { frames: 786, rows, rings, alerts, titles };
  });
  const beats = fs.readFileSync("music.py", "utf8").match(/for at in (\[[^\]]+\])/);
  if (!beats || JSON.stringify(JSON.parse(beats[1])) !== JSON.stringify(summary.rings))
    throw Error("audio sync");
  console.log(summary);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
