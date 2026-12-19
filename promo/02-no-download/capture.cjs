const fs = require("node:fs"),
  path = require("node:path"),
  { chromium } = require("playwright");
const build = require("esbuild").build;
const picks =
  "Screen CartSignIn Toast Input CartPromoInput HomeView ProductTile ProductRow ProductRowContent TileCounter Img ProductImage Stepper Header StoreHeader StoreHeaderActions StoreLogo Avatar IconButton Button Card Price FloatingActions QuickChip CategoryCard HomeSectionHeader CartView CartContinue CartDeliveryTotals CartProductLine Divider StickyFooter DoneScreen DoneDelivery".split(
    " ",
  );
const base = fs.existsSync("src/ui") ? process.cwd() : path.resolve("../..");
const aliases = {
  QueryBoundary: "p=>p.children()",
  useOrder: "()=>({data:window.order})",
  useSearch: "()=>({order:1042})",
  useNavigate: "()=>()=>{}",
  useToast: "()=>()=>{}",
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
  goodsCount: '()=>"1 товар"',
  orderLineKey: "i=>i.variantId",
  useCartDetails: "()=>({})",
  quantityState: "()=>({})",
  beforeRegularDiscount: "n=>n",
  multiplyMinor: "(x,q)=>x*q",
  favoriteLine: "()=>({})",
  hasFreeDeliveryBenefit: "()=>false",
  paymentLabel: '{cash:"Наличными"}',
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
            if (a.path === "../../contact")
              return { path: path.resolve(base, "src/features/contact/index.tsx") };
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

    const center = async (locator) => {
      const box = await locator.first().boundingBox({ timeout: 2000 });
      return [box.x + box.width / 2, box.y + box.height / 2];
    };
    const milk = page.locator('article[data-product-name="Молоко 3,2%"] .t145-counter button');
    for (const id of ["shop", "added", "cart", "success", "linked", "done"]) {
      if (id === "added") {
        await page.evaluate(() => window.scrollTo(0, 400));
        if ((await page.evaluate(() => window.scrollY)) !== 400) throw Error("short shop");
        targets.plus = await center(milk);
        await milk.first().click({ timeout: 2000 });
      } else {
        await page.evaluate((key) => {
          window.scrollTo(0, 0);
          window.show(key);
        }, id);
      }
      await page.waitForTimeout(400);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((i) => i.decode()));
      });
      const content = await page.locator("body").innerText();
      if (!content) throw Error(id);
      console.log(id, content);
      if (id === "shop") {
        const footer = page.locator("div.fixed").last();
        await footer.evaluate((x) => (x.style.visibility = "hidden"));
        await page.screenshot({
          path: "frames/shop.png",
          clip: { x: 0, y: 0, width: 390, height: 1140 },
          fullPage: true,
        });
        await footer.evaluate((x) => (x.style.visibility = "visible"));
        await page.addStyleTag({
          content:
            ".q145-home>section{visibility:hidden}body,html,#root,.q145-home{background:transparent!important}",
        });
        await page.screenshot({ path: "frames/controls.png", omitBackground: true });
        await page.evaluate(() =>
          document.querySelectorAll("style")[document.querySelectorAll("style").length - 1].remove(),
        );
        continue;
      }
      if (id === "added") targets.cart = await center(page.getByRole("button", { name: /Корзина/ }));
      if (id === "cart")
        targets.login = await center(page.getByRole("button", { name: /Войти через Telegram/ }));
      if (id === "success") targets.toast = await center(page.getByText("Вы вошли через Telegram"));
      if (id === "linked") targets.next = await center(page.locator(".b1-main-button"));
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
