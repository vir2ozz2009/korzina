import { createRoot } from "react-dom/client";
import { Screen } from "./src/app/shell/Screen";
import { ShopActions } from "./src/app/shell/ShopActions";
import { HomeView } from "./src/features/catalog/ui/HomeView";
import { QuickHome } from "./src/features/catalog/ui/QuickHome";
import { FavoriteButton } from "./src/features/favorites/FavoriteButton";
import { resolveTheme } from "./src/shared/theme-presets";
import { StoreHeader } from "./src/ui/StoreHeader";

const noop = () => {};
const categories = ["Выпечка", "Молочное", "Фрукты и ягоды", "Бакалея", "Завтраки"].map((name, i) => ({
  name,
  id: String(i),
  image: "home-" + ["cat-bakery", "cat-milk", "cat-fruit", "col-family", "col-breakfast"][i] + ".jpg",
}));
const products = [
  ["granola", "Гранола", "300 г", 45000, "granola.webp"],
  ["milk", "Молоко 3,2%", "1 л", 11900, "milk.webp"],
  ["croissant", "Круассан", "1 шт.", 16000, "home-croissant.jpg"],
  ["strawberry", "Клубника", "500 г", 59000, "home-strawberry.webp"],
].map(([id, name, unit, amountMinor, image]) => ({
  id,
  name,
  unit,
  image,
  amountMinor,
  currency: "RUB",
  href: "/p/" + id,
  cart: { value: 0, max: 20, onChange: noop },
  action: <FavoriteButton id={id} />,
}));
const header = (
  <StoreHeader
    name="Лавка у Марины"
    logo="home-mark.png"
    logoShape="circle"
    onAbout={noop}
    onProfile={noop}
    onChat={noop}
  />
);
createRoot(document.getElementById("root")).render(
  <div style={resolveTheme({ preset: "raspberry" })} className="q145-home">
    <Screen template="home" header={header}>
      <HomeView
        categories={categories}
        brands={[]}
        products={products}
        quick={<QuickHome />}
        allProductsHref="/catalog"
      />
    </Screen>
    <ShopActions search compact={false} />
  </div>,
);
