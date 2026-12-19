const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
async function run() {
  const code = await require("esbuild").build({
    entryPoints: ["fixture.jsx"],
    bundle: true,
    write: false,
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "home",
        setup(b) {
          b.onResolve({ filter: /^(\.|@tanstack)/ }, (a) => {
            if (!a.importer || a.importer.includes("node_modules")) return;
            for (const ext of [".ts", ".tsx"]) {
              const source = path.resolve(a.resolveDir, a.path + ext);
              if (fs.existsSync(source)) return { path: source };
            }
            return { path: path.resolve("mocks.js") };
          });
        },
      },
    ],
  });
  const browser = await chromium.launch({
    args: ["--single-process", "--disable-gpu", "--disable-background-networking"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 354, height: 701 },
      deviceScaleFactor: 1170 / 354,
      offline: true,
    });
    await page.route("**/*", (r) => (r.request().url().startsWith("file:") ? r.continue() : r.abort()));
    page.on("pageerror", (e) => console.error(e.stack.slice(0, 500)));
    await page.goto(pathToFileURL(path.resolve("capture.html")).href);
    const css = fs
      .readFileSync("demo.css", "utf8")
      .replaceAll(
        /url\([^)]*inter-([a-z-]+)-wght-normal-[^)]*\)/g,
        (_, v) =>
          'url("' +
          pathToFileURL(require.resolve("@fontsource-variable/inter/files/inter-" + v + "-wght-normal.woff2")).href +
          '")',
      );
    await page.addStyleTag({
      content:
        css +
        " html{--app-height:100dvh;--safe-top:0px;--safe-bottom:0px;--floating-bottom:14px}body{background:#f3f3f3}*{transition:none!important;animation:none!important;scrollbar-width:none!important;caret-color:transparent!important}",
    });
    await page.addScriptTag({ content: code.outputFiles[0].text });
    const target = page.getByRole("button", { name: "Любимый товар", exact: true });
    await target.waitFor({ timeout: 2500 });
    await page.getByRole("button", { name: "Профиль" }).waitFor({ timeout: 2500 });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode()));
    });
    await page.waitForTimeout(400);
    const bbox = await target.boundingBox();
    await page.screenshot({ path: "home.png" });
    await target.click();
    const to = await page.evaluate(() => window.destination);
    console.log(bbox, to);
    assert.equal(to, "/profile/favorite-product");
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
