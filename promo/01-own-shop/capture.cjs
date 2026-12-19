const fs = require("node:fs"),
  path = require("node:path"),
  { chromium } = require("playwright");
const build = require("esbuild").build;
const picks =
  "Screen SellerTabs Input CartPromoInput HomeView ProductTile ProductRow ProductRowContent TileCounter Img ProductImage Stepper Header StoreHeader StoreHeaderActions StoreLogo Avatar IconButton Button Card Price FloatingActions QuickChip CategoryCard HomeSectionHeader CartView CartContinue CartDeliveryTotals CartProductLine Divider StickyFooter DoneScreen DoneDelivery OrderDetails OrderOverview OrderIndicators OrderStageScale SellerComposition SellerCompositionLine".split(
    " ",
  );
const base = fs.existsSync("src/ui") ? process.cwd() : path.resolve("../..");
const aliases = {
  QueryBoundary: "p=>p.children()",
  useOrder: "()=>({data:window.order})",
  useSearch: "()=>({order:1042})",
  useNavigate: "()=>()=>{}",
  useToast: "()=>()=>{}",
  useRouterState: '()=>({pathname:"/seller/orders/1042"})',
  useViewport: "()=>false",
  useSellerOrderBadge: "()=>({data:{count:1}})",
  sellerShowcase: "false",
  sellerHistory: "{visit:()=>{}}",
  sellerTab: '()=>"/seller/orders"',
  useRouter: "()=>({})",
  usePointerFocus: "()=>({})",
  useFittingRail: "()=>({})",
  interactive: '"cursor-pointer"',
  clearDoneAnimation: "()=>{}",
  hasDoneAnimation: "()=>false",
  formatMinor: 'n=>(n/100)+" ₽"',
  formatReceivingTime: '()=>"Сегодня, 19 декабря · 19:00–20:00"',
  formatShopDay: '()=>"Сегодня"',
  shopDateTime: '()=>({date:"2026-12-19",time:"09:41"})',
  imagePosition: '()=>"center"',
  imageSource: "src=>({src})",
  goodsCount: '()=>"2 товара"',
  orderLineKey: "i=>i.variantId",
  useCompositionQuote: "()=>({})",
  useProposeComposition: "()=>({})",
  useCartDetails: "()=>({})",
  quantityState: "()=>({})",
  beforeRegularDiscount: "n=>n",
  multiplyMinor: "(x,q)=>x*q",
  favoriteLine: "()=>({})",
  hasFreeDeliveryBenefit: "()=>false",
  paymentLabel: '{cash:"Наличными"}',
  TimeControls: '()=>React.createElement("button",{className:"r6-link"},"Изменить время")',
};
for (const key of "SkeletonBlock CartNotice CartGroupPromos CartGiftHints CartPromotion PreviewCartPromotion CartGroupDetails Sheet PaymentHelp OrderMoneyActions RatingStar BrandTile StatusPill".split(
  " ",
))
  aliases[key] = "()=>null";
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
            if (picks.includes(name))
              return {
                path: path.resolve(a.path.startsWith("./src/") ? base : a.resolveDir, a.path + ".tsx"),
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
  const browser = await chromium.launch({
    args: process.env.PROMO_SINGLE ? ["--single-process", "--disable-gpu"] : [],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 740 }, deviceScaleFactor: 3 });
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
    for (const id of ["shop", "first", "both", "cart", "done", "seller", "accepted"]) {
      if (id === "seller") await page.setViewportSize({ width: 390, height: 780 });
      if (["first", "both"].includes(id))
        await page
          .locator(".t145-counter")
          .nth(id === "first" ? 0 : 1)
          .locator("button")
          .first()
          .click({ timeout: 2000 });
      else await page.evaluate((key) => window.show(key), id);
      await page.waitForTimeout(430);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
      });
      if (!(await page.locator("body").innerText())) throw Error(id);
      console.log(id, await page.locator("body").innerText());
      const selector = {
        shop: ".t145-counter button",
        first: ".t145-counter button",
        both: 'button:has-text("Корзина")',
        cart: ".b1-main-button",
        seller: 'button:has-text("Принять")',
      }[id];
      if (selector) {
        let rect = await (id === "first"
          ? page.locator(".t145-counter").nth(1).locator("button")
          : page.locator(selector)
        )
          .first()
          .boundingBox({ timeout: 2000 });
        targets[id] = [rect.x + rect.width / 2, rect.y + rect.height / 2];
      }
      await page.screenshot({ path: "frames/" + id + ".png" });
    }
    fs.writeFileSync("frames/targets.json", JSON.stringify(targets));
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
