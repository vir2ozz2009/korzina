const fs = require("node:fs"),
  path = require("node:path"),
  { chromium } = require("playwright");
const mocks = {
  ...Object.fromEntries(
    "currentInventory readBundleAttempt storefrontProducts ProductReviews ProductGroupOffers Outlet ContactSheet useStartChoice errorKind useChoiceReturn useChoiceBack buyerSessionEpoch useQueryClient usePointerFocus ImageViewer Feedback useViewport"
      .split(" ")
      .map((n) => [n, "()=>null"]),
  ),
  useContact: "()=>({data:{telegramLinked:true}})",
  useFavoritePrices: '()=>({data:{currency:"RUB",product:window.granola}})',
  usePublicTerms: "()=>({data:window.status16})",
  useFavoriteStatus: "()=>({data:window.status16})",
  useFavorites: "()=>({selected:new Set()})",
  useFavoriteActor: '()=>({data:"anna"})',
  useFavoriteProducts:
    'q=>({data:{pages:[{items:window.items.filter(p=>p.name.toLowerCase().includes(q)),currency:"RUB"}]}})',
  useConfirmation: "()=>({data:window.confirmation})",
  useFavoriteCommand: "()=>({})",
  useParams: '()=>({id:"granola"})',
  useSearch: "()=>({variant:window.variant})",
  useProduct: "()=>({data:window.granola})",
  useRouter: "()=>({})",
  useBack: "()=>()=>{}",
  useRouterState: 'p=>p.select({location:{pathname:"/"},matches:[{staticData:{}}]})',
  useNavigate: "()=>()=>{}",
  useToast: "()=>()=>{}",
  bootstrap: '{name:"Лавка у Марины"}',
  useCart: '()=>({confirmedCart:{lines:[],adjustments:[]},query:{data:{count:0,totalMinor:0,currency:"RUB"}}})',
  selectOffer: "v=>({variant:v[0]})",
  quantityState: "()=>({max:20})",
  toTiles: "()=>[]",
  useCartRecalculating: "()=>false",
  interactive: '"cursor-pointer"',
  QueryBoundary: "p=>p.children(p.query.data)",
  HttpError: "class extends Error{}",
};
async function go() {
  const script = await require("esbuild").build({
    entryPoints: ["fixture.jsx"],
    bundle: true,
    write: false,
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "local",
        setup(b) {
          b.onResolve({ filter: /^(\.|@tanstack)/ }, (a) => {
            if (!a.importer || a.importer.includes("node_modules")) return;
            if (a.path === "../../favorite-product") return { path: path.resolve("favorite16.jsx") };
            if (a.path === "../../favorites")
              return { path: path.resolve("src/features/favorites/FavoriteButton.tsx") };
            for (const ext of [".tsx", ".ts"]) {
              const f = path.resolve(a.resolveDir, a.path + ext);
              if (fs.existsSync(f)) return { path: f };
            }
            return { path: a.path, namespace: "stub" };
          });
          b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
            contents:
              "module.exports=new Proxy({" +
              Object.entries(mocks)
                .map(([k, v]) => k + ":" + v)
                .join(",") +
              "},{get:(t,k)=>k in t?t[k]:()=>null})",
            resolveDir: process.cwd(),
          }));
        },
      },
    ],
  });
  const browser = await chromium.launch({ args: ["--single-process", "--disable-gpu"] });
  try {
    const page = await browser.newPage({ viewport: { width: 354, height: 701 }, deviceScaleFactor: 1170 / 354 });
    await page.route("**/*", (r) => (r.request().url().startsWith("file:") ? r.continue() : r.abort()));
    page.on("pageerror", (e) => console.error(e.stack.slice(0, 500)));
    await page.goto("file://" + path.resolve("capture.html"));
    await page.clock.setFixedTime(new Date("2026-12-19T09:41:02+03:00"));
    const css = fs
      .readFileSync("demo.css", "utf8")
      .replaceAll(
        /url\([^)]*inter-([a-z-]+)-wght-normal-[^)]*\)/g,
        'url("../node_modules/@fontsource-variable/inter/files/inter-$1-wght-normal.woff2")',
      );
    await page.addStyleTag({
      content:
        css +
        " html{--app-height:100dvh;--safe-top:0px;--safe-bottom:0px;--floating-bottom:14px}body{background:#f3f3f3}*{transition:none!important;animation:none!important;scrollbar-width:none!important;caret-color:transparent!important}",
    });
    await page.addScriptTag({ content: script.outputFiles[0].text });
    let metrics = {};
    async function snap(name) {
      await page.waitForTimeout(100);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((i) => i.decode()));
      });
      const state = await page.evaluate(() => {
        const box = (e) => {
          let { x, y, width, height } = e.getBoundingClientRect();
          return [x + width / 2, y + height / 2, width, height].map((v) => +v.toFixed(1));
        };
        const input = document.querySelector("input[type=search]");
        let caret = null;
        if (input) {
          const ctx = document.createElement("canvas").getContext("2d"),
            s = getComputedStyle(input);
          ctx.font = s.font;
          ctx.letterSpacing = s.letterSpacing;
          caret = [input.getBoundingClientRect().x + ctx.measureText(input.value).width, box(input)[1]];
        }
        return {
          text: document.body.innerText,
          buttons: [...document.querySelectorAll("button,.b2-price-line,.prices,h1")].map((b) => [
            b.innerText || b.ariaLabel || b.className,
            ...box(b),
          ]),
          caret,
        };
      });
      if (!state.text) throw Error("blank " + name);
      metrics[name] = state;
      if (!name.startsWith("type")) console.log(name, state.text.replaceAll("\n", " "), state.buttons);
      await page.screenshot({ path: name + ".png", animations: "disabled" });
    }
    for (const name of ["hero", "start", "pick", "confirm", "success"]) {
      await page.evaluate((n) => window.show(n), name);
      await snap(name);
      if (name === "pick") {
        for (let i = 1; i <= 7; i++) {
          await page.locator("input[type=search]").fill("гранола".slice(0, i), { timeout: 3000 });
          await snap("type" + i);
        }
      }
    }
    fs.writeFileSync("metrics.json", JSON.stringify(metrics, null, 2));
  } finally {
    await browser.close();
  }
}
go().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
