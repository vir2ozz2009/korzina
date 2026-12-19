const path = require("node:path"),
  fs = require("node:fs"),
  esbuild = require("esbuild"),
  { chromium } = require("playwright");
const W = 390,
  H = 772,
  DPR = Number(process.env.DPR || 3);
(async () => {
  await esbuild.build({
    entryPoints: ["fixture.jsx"],
    jsx: "automatic",
    bundle: true,
    platform: "browser",
    outfile: "app.js",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "offline",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) => {
            if (!a.importer || a.importer.includes("node_modules")) return;
            if (
              a.path.startsWith(".") &&
              [".ts", ".tsx", ".jsx"].some((ext) => fs.existsSync(path.resolve(a.resolveDir, a.path + ext)))
            )
              return;
            if (a.path.startsWith(".") || a.path.startsWith("@tanstack/")) return { path: path.resolve("mocks.js") };
          });
        },
      },
    ],
  });
  const css = fs
    .readFileSync("demo.css", "utf8")
    .replace(
      /url\([^)]*inter-([a-z-]+)-wght-normal-[^)]*\)/g,
      'url("../node_modules/@fontsource-variable/inter/files/inter-$1-wght-normal.woff2")',
    );
  fs.writeFileSync(
    "index.html",
    '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
      css +
      '\n#root:after{content:"";position:fixed;inset:auto 0 0;height:var(--seller-tab-height);background:var(--background);z-index:3}</style><body><div id="root" data-seller="true"></div><script src="app.js"></script></body></html>',
  );
  const browser = await chromium.launch({ args: ["--single-process", "--disable-gpu"] });
  try {
    const p = await browser.newPage({
      viewport: { width: W, height: H },
      deviceScaleFactor: DPR,
      reducedMotion: "reduce",
      locale: "ru-RU",
      offline: true,
    });
    await p.route(/^https?:/, (route) => route.abort());
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e);
    });
    p.on("requestfailed", (r) => console.error("request failed", r.url()));
    p.setDefaultTimeout(6000);
    const data = {};
    const settle = async () => {
      await p.evaluate(async () => {
        document.activeElement?.blur();
        await document.fonts.ready;
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        await Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getTiming().iterations === 1)
            .map((a) => a.finished.catch(() => {})),
        );
      });
    };
    const shoot = async (name, fullPage = false) => {
      if (process.env.SCROLL_ONLY && !fullPage) return;
      await settle();
      data[name] = await p.evaluate(() => {
        const box = (e) => {
          const { x, y, width: w, height: h } = e.getBoundingClientRect();
          return [x, y, w, h].map((n) => +n.toFixed(1));
        };
        const elements = [
          ...document.querySelectorAll(
            'input,button,.program-heading > *,[role="status"],[role="dialog"],.favorite-conditions,nav,header,.favorite-summary,.favorite-field-choices,legend',
          ),
        ];
        return {
          scrollY,
          height: document.documentElement.scrollHeight,
          boxes: elements.map((el) => [
            el.tagName,
            el.ariaLabel || el.labels?.[0]?.textContent || el.textContent.slice(0, 35),
            el.value || "",
            ...box(el),
          ]),
        };
      });
      await p.screenshot({ path: name + ".png", fullPage, animations: "disabled" });
      console.log(
        name,
        data[name].scrollY,
        data[name].boxes
          .filter(
            (b) =>
              ["INPUT", "DIV"].includes(b[0]) ||
              b[1].includes("Опубликовать") ||
              b[1].includes("товары ·") ||
              b[1].includes("Готово") ||
              b[1].includes("Дополнительные"),
          )
          .map((b) => b.slice(1).join("|"))
          .join("  "),
      );
      if (!process.env.SCROLL_ONLY) fs.writeFileSync("metrics.json", JSON.stringify(data, null, 2));
    };
    const click = async (selector) => p.locator(selector).first().click({ force: true });
    const input = async (i, value) => p.locator("input[type=text],input[inputmode]").nth(i).fill(value);
    await p.goto("file://" + path.resolve("index.html"));
    await p.waitForSelector(".favorite-program");
    await shoot("s10");
    await input(0, "20");
    await shoot("s20");
    await click("input[type=radio] >> nth=1");
    await shoot("sscope");
    await click('button:has-text("Выбрать товары")');
    await p.waitForSelector("input[type=checkbox]");
    await p.waitForTimeout(650);
    await shoot("sproducts");
    await click("input[type=checkbox]");
    await shoot("sgranola");
    await click("input[type=checkbox] >> nth=1");
    await shoot("smilk");
    await click('button:has-text("Готово")');
    await p.waitForSelector("[role=dialog]", { state: "detached" });
    await shoot("spicks");
    await click("button[aria-expanded]");
    await p.waitForSelector("input[inputmode=numeric]");
    await shoot("sexpand");
    const scrollStyle = await p.addStyleTag({
      content: "#root:after, .smm-capsule, #root section > .sticky:last-child {visibility:hidden!important}",
    });
    await shoot("sscroll", true);
    await scrollStyle.evaluate((el) => el.remove());
    if (process.env.SCROLL_ONLY) return;
    await p.evaluate(() =>
      window.scrollTo(
        0,
        Math.round(document.querySelectorAll("input[inputmode=numeric]")[1].getBoundingClientRect().top) - 475,
      ),
    );
    await shoot("sconfig");
    await input(2, "7");
    await shoot("sweek");
    await input(1, "7");
    await shoot("sterm");
    await click('button:has-text("Опубликовать")');
    await p.waitForSelector("[role=dialog]");
    await p.waitForTimeout(650);
    await shoot("ssummary");
    await p.getByRole("dialog").getByRole("button", { name: "Опубликовать", exact: true }).click();
    await p.waitForSelector("[role=dialog]", { state: "detached" });
    await p.getByText("Действует", { exact: true }).waitFor();
    await p.getByText("Условия опубликованы. Программа действует.", { exact: true }).waitFor();
    await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await shoot("sactive");
    if (errors.length) throw Error(errors.join(";"));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
