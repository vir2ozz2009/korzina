import React from "react";
import { createRoot } from "react-dom/client";
import { ProductScreen } from "./src/features/catalog/ui/ProductScreen";
import { FavoritePicker } from "./src/features/favorite-product/ui/FavoritePicker";
import { FavoriteProfile } from "./src/features/favorite-product/ui/FavoriteProfile";
import { ShopActions } from "./src/app/shell/ShopActions";
import { resolveTheme } from "./src/shared/theme-presets";
const root = createRoot(document.getElementById("root"));
const product = (productId, name, nameV, priceMinor, image) => ({
  productId,
  name,
  image,
  currency: "RUB",
  description: "",
  recommendations: { items: [] },
  variants: [
    {
      id: productId,
      name: nameV,
      available: true,
      stock: 20,
      baseMinor: priceMinor,
      priceMinor,
      expectedMinor: priceMinor * 0.8,
    },
  ],
  images: [{ src: image, id: productId }],
});
const g = product("granola", "Гранола", "300 г", 45000, "granola.webp");
const milk = product("milk", "Молоко 3,2%", "1 л", 11900, "milk.webp");
const program = {
  startMode: "immediate",
  changeDays: 7,
  durationDays: 7,
  assortment: { mode: "selected", productIds: ["granola", "milk"] },
  rateBps: 2000,
};
const startAt = Date.parse("2026-12-19T09:41:00+03:00");
const assignment = {
  ...g,
  startAt,
  terms: program,
  effectiveEndAt: startAt + 604800000,
  nextChangeAt: startAt + 604800000,
  timeZone: "Europe/Moscow",
};
const currency = "RUB";
window.granola = g;
window.items = [g, milk];
window.confirmation = {
  canConfirm: true,
  currency,
  product: g,
  input: { action: "choose", variantId: "granola" },
  assignment,
};
window.show = (name) => {
  const picked = ["hero", "success"].includes(name);
  window.status16 = {
    program,
    currency,
    hasSelection: picked,
    canChoose: !picked,
    current: picked ? assignment : null,
    activeProductId: picked ? "granola" : null,
    reason: picked ? "change-too-early" : undefined,
    changeAllowedAt: picked ? assignment.nextChangeAt : null,
  };
  window.variant = name === "confirm" ? "granola" : undefined;
  const Screen =
    name === "hero" ? ProductScreen : ["start", "success"].includes(name) ? FavoriteProfile : FavoritePicker;
  root.render(
    <div style={resolveTheme({ preset: "raspberry" })} key={name}>
      <Screen />
      <ShopActions compact search={false} />
    </div>,
  );
};
