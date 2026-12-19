const fs = require("node:fs"),
  path = require("node:path");
const { chromium } = require("playwright");
const { build } = require("esbuild");
const sharp = require("sharp");
const assert = require("node:assert/strict");
const aliases = {
  CartGroupPromos: "()=>null",
  CartGiftHints: "()=>null",
  CartReferral: "()=>null",
  SkeletonBlock: "()=>null",
  CartNotice: "()=>null",
  Sheet: "()=>null",
  useChoiceReturn: "()=>null",
  bootstrap: '{features:{promotions:true},timeZone:"Europe/Moscow"}',
  useNavigate: "()=>()=>{}",
  useContact: "()=>({data:{telegramLinked:true}})",
  usePublicTerms: "()=>({data:{program:{rateBps:2000}}})",
  useFavoriteStatus: "()=>({})",
  useCartDetails: "()=>({})",
  usePointerFocus: "()=>({})",
  QueryBoundary: "p=>p.children()",
  interactive: '"cursor-pointer"',
  imagePosition: '()=>"center"',
  imageSource: "src=>({src})",
};
(async () => {
  const script = await build({
    entryPoints: ["fixture.jsx"],
    bundle: true,
    write: false,
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "cart",
        setup(b) {
          b.onResolve({ filter: /^(\.|@tanstack)/ }, (a) => {
            if (!a.importer || a.importer.includes("node_modules")) return;
            for (const ext of [".tsx", ".ts"]) {
              const full = path.resolve(a.resolveDir, a.path + ext);
              if (fs.existsSync(full)) return { path: full };
            }
            return { path: a.path, namespace: "mock" };
          });
          b.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
            contents:
              "module.exports=new Proxy({" +
              Object.entries(aliases)
                .map(([k, v]) => k + ":" + v)
                .join(",") +
              "},{get:(t,k)=>k in t?t[k]:()=>null})",
            resolveDir: process.cwd(),
          }));
        },
      },
    ],
  });
  const css = fs
    .readFileSync("demo.css", "utf8")
    .replaceAll(
      /url\([^)]*inter-([a-z-]+)-wght-normal-[^)]*\)/g,
      'url("../node_modules/@fontsource-variable/inter/files/inter-$1-wght-normal.woff2")',
    );
  const browser = await chromium.launch({ args: ["--single-process", "--disable-gpu"] });
  try {
    const page = await browser.newPage({ viewport: { width: 354, height: 701 }, deviceScaleFactor: 1170 / 354 });
    page.on("pageerror", (e) => console.error(e.stack.slice(0, 500)));
    await page.route("**/*", (r) => (r.request().url().startsWith("file:") ? r.continue() : r.abort()));
    await page.goto("file://" + path.resolve("capture.html"));
    await page.addStyleTag({
      content:
        css +
        " html{--app-height:100dvh;--safe-top:0px;--safe-bottom:0px;--floating-bottom:14px;--tab-height:var(--seller-tab-height)}body{background:#f3f3f3}*{transition:none!important;animation:none!important;scrollbar-width:none!important}",
    });
    await page.addScriptTag({ content: script.outputFiles[0].text });
    await page.locator(".c34-products img").waitFor({ timeout: 16000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode()));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    const body = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    console.log(body);
    for (const s of ["Гранола", "300 г", "360 ₽", "450 ₽", "Любимый товар −20% · −90 ₽", "К оформлению · 360 ₽"])
      assert(body.includes(s), s);
    const pic = await page.screenshot({ path: "cart.png" });
    await sharp(pic).webp({ lossless: true }).toFile("cart.webp");
    await sharp(pic).resize(390).png().toFile("check.png");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
