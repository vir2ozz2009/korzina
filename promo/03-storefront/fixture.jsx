import React from "react";
import { createRoot } from "react-dom/client";
import { Heart, ShoppingBag, BadgePercent } from "lucide-react";
import { Screen } from "./src/app/shell/Screen";
import { Header } from "./src/app/shell/Header";
import { HomeView } from "./src/features/catalog/ui/HomeView";
import { CollectionRail } from "./src/features/materials/ui/HomeMaterials";
import { ProductList } from "./src/features/catalog/ui/ProductList";
import { StoreHeader } from "./src/ui/StoreHeader";
import { QuickChip } from "./src/ui/QuickChip";
import { FloatingActions } from "./src/ui/FloatingActions";
import { resolveTheme } from "./src/shared/theme-presets";
import { ShopThemeSettings } from "./src/features/seller/ui/settings/ShopThemeSettings";
import { GroupEditor } from "./src/features/seller/ui/catalog/GroupEditor";
import { MaterialEditor } from "./src/features/materials/ui/MaterialEditor";
import { ProductPicker } from "./src/features/materials/ui/MaterialPicker";
const noop = () => {};
const title = "Новые поступления",
  name = "Лавка у Марины",
  photo = "assets/strawberry.webp",
  logo = "frames/mark.png";
const categories = ["Выпечка", "Молочное", "Фрукты и ягоды", "Бакалея", "Завтраки"].map((name, i) => ({
  name,
  id: String(i),
  image: "assets/" + ["cat-bakery", "cat-milk", "cat-fruit", "col-family", "col-breakfast"][i] + ".jpg",
}));
const brand = { name, id: "marina", image: logo };
const products = [
  ["Хлеб на закваске", 29000, "assets/bread.jpg"],
  ["Круассан", 16000, "assets/croissant.jpg"],
  ["Клубника", 59000, photo, "500 г"],
  ["Молоко 3,2%", 11900, "assets/milk.webp", "1 л"],
].map(([name, amountMinor, image, unit = "1 шт."], i) => ({
  name,
  id: String(i + 1),
  amountMinor,
  image,
  unit,
  currency: "RUB",
  href: "#",
  stock: 24,
  cart: { value: 0, max: 24, onChange: noop },
  action: (
    <button className="grid size-11 place-items-center">
      <Heart size={21} />
    </button>
  ),
}));
window.berry = products[2];
window.picker = [products[2], products[0], products[1], products[3]].map((p) => ({
  ...p,
  name: p.name + (p.unit === "1 шт." ? "" : ", " + p.unit),
  available: true,
  status: "selling",
}));
const material = { id: "berries", title, photo, crop: { x: 0.5, y: 0.5, scale: 1 } };
const controls = (
  <div className="fixed inset-x-3 bottom-(--floating-bottom) z-20">
    <FloatingActions count={0} totalMinor={0} currency="RUB" onCart={noop} onSearch={noop} />
  </div>
);
function Home({ step }) {
  const quick = (
    <section className="q145-quick">
      <div className="q145-rail">
        {[
          [ShoppingBag, "Заказы"],
          [Heart, "Избранное"],
          [BadgePercent, "Скидки"],
        ].map(([Icon, name]) => (
          <QuickChip key={name} icon={<Icon size={18} />} onClick={noop}>
            {name}
          </QuickChip>
        ))}
      </div>
    </section>
  );
  return (
    <div className="q145-home">
      <Screen
        template="home"
        header={
          <StoreHeader
            name={name}
            logo={logo}
            onAbout={noop}
            logoShape="circle"
            onProfile={noop}
            onChat={noop}
          />
        }
      >
        <HomeView
          categories={categories.filter((c, i) => step === 0 || i !== 3)}
          quick={quick}
          brands={step < 2 ? [brand] : []}
          products={products}
          collections={step === 3 ? <CollectionRail items={[material]} /> : null}
          onAllProducts={noop}
        />
      </Screen>
      {controls}
    </div>
  );
}
const frame = (body, footer, header = { title: "Оформление витрины" }) => (
  <div className="seller-products-165" style={{ "--tab-height": "0px" }}>
    <Screen
      template="form"
      header={
        <div className={header.status ? "smm-editor-header bg-card" : ""}>
          <Header title={header.title} catalog onBack={noop} />
          {header.status && <div className="smm-editor-header-status">{header.status}</div>}
        </div>
      }
      footer={footer}
    >
      {body}
    </Screen>
  </div>
);
function Render({ view, step = 0, color = "raspberry", pick = false }) {
  const theme = color.startsWith("#") ? { custom: color } : { preset: color };
  window.theme = theme;
  if (view === "shop" || view === "detail")
    return (
      <div style={resolveTheme(theme)}>
        {view === "shop" ? (
          <Home step={step} />
        ) : (
          <>
            <ProductList scope="collection:berries" title={title} />
            {controls}
          </>
        )}
      </div>
    );
  const common = { frame, store: "marina", storefront: "https://marina.korzina.app" };
  if (view === "theme") return <ShopThemeSettings {...common} storefrontUrl={common.storefront} />;
  if (view === "categories" || view === "brands") {
    const item = view === "categories" ? categories[3] : brand;
    return (
      <GroupEditor
        {...common}
        kind={view}
        canWrite
        initial={{ ...item, visible: true, onStorefront: true, photo: { src: item.image } }}
        groups={[]}
      />
    );
  }
  window.editor = {
    draft: {
      ...material,
      title: title.slice(0, Math.max(0, step)),
      photoId: step < 0 ? null : "img",
      products: step > 17 ? ["3"] : [],
    },
    photo: step < 0 ? "" : photo,
    upload: {},
    products: { data: window.picker },
    command: {},
    patch: noop,
  };
  return (
    <>
      <MaterialEditor {...common} kind="collections" />
      {pick && (
        <ProductPicker selected={pick === 2 ? ["3"] : []} store="marina" onDone={noop} onCancel={noop} />
      )}
    </>
  );
}
const root = createRoot(document.querySelector("#root"));
window.show = (props) => root.render(<Render key={JSON.stringify(props)} {...props} />);
