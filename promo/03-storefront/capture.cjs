const fs = require("node:fs"),
  path = require("node:path"),
  { chromium } = require("playwright");
const build = require("esbuild").build;
const picks =
  "Screen Input HomeView ProductTile TileCounter Img ProductImage Stepper Header StoreHeader StoreHeaderActions StoreLogo Avatar IconButton Button Card Price FloatingActions QuickChip CategoryCard HomeSectionHeader Divider StickyFooter CollectionRail HomeMaterials CollectionCard ProductList CatalogTemplate CatalogFilters Chip Checkbox Sheet SheetContent MaterialPicker MaterialEditor CollectionFields ShopThemeSettings ThemePicker SettingsEditor ListItem GroupEditor GroupFields CatalogPhotoSection SellerSections CatalogEditorFrame StatusPill Switch IconSquare BrandTile SectionPhoto".split(
    " ",
  );
const ts =
  "theme-presets useFittingRail material-classes material-art filter-labels OverlayPortalContext".split(" ");
const aliases = {
  useQueryClient: "()=>({})",
  useToast: "()=>()=>{}",
  usePointerFocus: "()=>({})",
  Dialog: "()=>null",
  MaterialOverlays: "()=>null",
  RatingStar: "()=>null",
  useViewport: "()=>false",
  Radio: "()=>null",
  SkeletonBlock: "()=>null",
  bootstrap: "{}",
  QueryBoundary: "p=>p.children(p.query.data)",
  useSellerSetting: "()=>({data:{theme:window.theme,canWrite:true}})",
  useBlocker: "()=>({})",
  useNavigate: "()=>()=>{}",
  useRouterState: "p=>p.select({location:{pathname:'/'},matches:[{staticData:{}}]})",
  useBack: "()=>()=>{}",
  useCatalogNav: "()=>({params:new URLSearchParams()})",
  useCatalogCommand: "()=>({})",
  useCatalogPhotos: "(s,a)=>({items:a,values:a})",
  imagePosition: '()=>"center"',
  imageSource: 'src=>typeof src==="object"?src:{src}',
  interactive: '"cursor-pointer"',
  formatMinor: 'n=>(n/100)+" ₽"',
  useCatalogProducts: "()=>({data:{pages:[{items:window.picker}]}})",
  useMaterialEditor: "()=>window.editor",
  count: "s=>s.length",
  visual: "x=>x",
  resolveDocumentImage: "x=>x",
  useMaterialProfile: "()=>({width:800,height:800,deviation:60})",
  useSheetViewport: "()=>({})",
  useDeferredOpen: "x=>x",
  useShowcaseBanner: "()=>null",
  useCart: "()=>({query:{}})",
  useProductList:
    "()=>({data:{pages:[{items:[window.berry],offers:{currency:'RUB'},categories:[],brands:[]}]}})",
  storefrontProducts: "x=>x",
  toTiles: "o=>o.products",
  useSearch: "()=>({})",
  readFilterParams: "()=>({})",
  HttpError: "class extends Error{}",
};
const base = fs.existsSync("src/ui") ? process.cwd() : path.resolve("../..");
async function run() {
  const script = await build({
    entryPoints: ["fixture.jsx"],
    bundle: true,
    write: false,
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "fixture",
        setup(b) {
          b.onResolve({ filter: /^(\.|@tanstack)/ }, (a) => {
            if (!a.importer || a.importer.includes("node_modules")) return;
            const name = path.basename(a.path);
            if (ts.includes(name) || picks.includes(name))
              return {
                path: path.resolve(
                  a.path.startsWith("./src/") ? base : a.resolveDir,
                  a.path + (ts.includes(name) ? ".ts" : ".tsx"),
                ),
              };
            return { path: a.path, namespace: "fixture" };
          });
          b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents:
              'const React=require("react");module.exports=new Proxy({' +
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
    .readFileSync(process.argv[2] || "demo.css", "utf8")
    .replaceAll(
      /url\([^)]*inter-([a-z-]+)-wght-normal-[^)]*\)/g,
      'url("node_modules/@fontsource-variable/inter/files/inter-$1-wght-normal.woff2")',
    );
  for (const H of process.env.SHOT_HEIGHT ? [Number(process.env.SHOT_HEIGHT)] : [852, 740]) {
    const browser = await chromium.launch({
      args: process.env.PROMO_SINGLE ? ["--single-process", "--disable-gpu"] : [],
    });
    try {
      const page = await browser.newPage({
        viewport: { width: 390, height: H },
        deviceScaleFactor: H === 740 ? 3 : 2,
      });
      page.on("pageerror", (e) => console.error(e.stack.slice(0, 500)));
      await page.route("**/*", (r) => (r.request().url().startsWith("file:") ? r.continue() : r.abort()));
      await page.goto("file://" + path.resolve("capture.html"));
      await page.addStyleTag({
        content:
          css +
          " html{--app-height:100dvh;--safe-top:0px;--safe-bottom:0px;--floating-bottom:14px;--tab-height:var(--seller-tab-height)}body{background:#f3f3f3}.r6-canvas{--tab-height:var(--seller-tab-height)}*{transition:none!important;animation:none!important;scrollbar-width:none!important}",
      });
      await page.addScriptTag({ content: script.outputFiles[0].text });
      const targets = {};

      const center = async (locator) => {
        const box = await locator.first().boundingBox({ timeout: 2000 });
        return [box.x + box.width / 2, box.y + box.height / 2];
      };
      const show = async (view, step, color, pick) => {
        await page.evaluate(
          (props) => {
            scrollTo(0, 0);
            window.show(props);
          },
          { view, step, color, pick },
        );
        await page.waitForTimeout(pick ? 450 : 100);
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all([...document.images].map((i) => i.decode()));
        });
        await page.waitForTimeout(60);
      };
      const snap = async (id) => {
        const content = await page.locator("body").innerText();
        if (!content) throw Error("blank " + id);
        console.log(id, content.replaceAll("\n", " ").slice(0, 125));
        await page.screenshot({ path: "frames/" + id + ".png" });
      };
      const loc = (s) => page.locator(s);
      const btn = (name) => page.getByRole("button", { name, exact: true });
      const dark = "#2F7D4F";
      if (H === 852) {
        await show("theme");
        targets.green = await center(btn("Зелень"));
        targets.color = await center(loc("input[type=color]"));
        await snap("theme");
        await btn("Зелень").click({ timeout: 1500 });
        await snap("green");
        for (const v of ["categories", "brands"]) {
          await show(v);
          targets[v] = await center(loc("input[role=switch]"));
          await snap(v);
          await loc("input[role=switch]").click({ timeout: 1800 });
          await snap(v + "Off");
        }
        for (let i = -1; i <= 18; i++) {
          await show("form", i);
          if (i >= 0 && i <= 17) {
            targets.caret ??= [];
            targets.caret.push(
              await loc("input[name=title]").evaluate((n) => {
                const b = n.getBoundingClientRect(),
                  cs = getComputedStyle(n),
                  ctx = document.createElement("canvas").getContext("2d");
                ctx.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
                ctx.letterSpacing = cs.letterSpacing;
                return [
                  b.left + parseFloat(cs.paddingLeft) + ctx.measureText(n.value).width,
                  b.top + b.height / 2,
                ];
              }),
            );
          }
          if (i === -1) targets.photo = await center(btn("Загрузить фото"));
          if (i === 18) targets.save = await center(btn("Опубликовать"));
          await snap("form" + i);
        }
        for (let i = 1; i <= 2; i++) {
          await show("form", 17, undefined, i);
          targets.berry = await center(page.getByText("Клубника, 500 г", { exact: true }));
          await snap("pick" + i);
        }
        const colors = [
          "#B64A4A",
          "#B2583A",
          "#AB652E",
          "#9D7027",
          "#8D7925",
          "#758428",
          "#5F872E",
          "#488734",
          "#348639",
          "#2F8342",
          dark,
        ];
        targets.colors = colors;
        for (const [i, color] of colors.entries()) {
          await show("theme", 0, color);
          await snap("color" + i);
          await show("shop", 0, color);
          await snap("hue" + i);
          if (i === colors.length - 1)
            targets.cats = await loc(".category-card").evaluateAll((nodes) =>
              nodes.map((n) => {
                const { x, y, width, height } = n.getBoundingClientRect();
                return [x, y, width, height];
              }),
            );
        }
        for (const [id, color] of [
          ["start", "raspberry"],
          ["herb", "herb"],
        ]) {
          await show("shop", 0, color);
          await snap(id);
        }
        for (let i = 1; i <= 3; i++) {
          await show("shop", i, dark);
          await snap("home" + i);
          if (i === 1)
            targets.after = await loc(".category-card").evaluateAll((nodes) =>
              nodes.map((n) => n.getBoundingClientRect().x),
            );
          if (i < 3) {
            const off = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
            if (i === 1) targets.scroll = off;
            const footer = loc("div.fixed").last();
            await footer.evaluate((n) => (n.style.visibility = "hidden"));
            await page.screenshot({ path: "frames/long" + i + ".png", fullPage: true });
            await footer.evaluate((n) => (n.style.visibility = "visible"));
            await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
            await snap("lower" + i);
          }
        }
      } else {
        for (const color of ["raspberry", "herb", "sea"]) {
          await show("shop", 0, color);
          await snap("hero" + color);
        }
        await show("shop", 3, dark);
        targets.tile = await center(loc(".collection34"));
        await snap("shop");
        await show("detail", 0, dark);
        targets.product = await center(loc("article[data-product-name]"));
        await snap("detail");
      }
      await page.close();
      const file = "frames/targets.json";
      fs.writeFileSync(
        file,
        JSON.stringify({ ...(H === 740 ? JSON.parse(fs.readFileSync(file)) : {}), ...targets }),
      );
    } finally {
      await browser.close();
    }
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
