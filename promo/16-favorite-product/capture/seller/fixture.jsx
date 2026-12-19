import { createRoot } from "react-dom/client";
import { SellerScreen } from "./src/features/favorite-product/ui/SellerScreen";
const now = Date.parse("2026-12-19T09:41:00+03:00");
Date.now = () => now;
const terms = {
  rateBps: 1000,
  assortment: { mode: "all" },
  startMode: "immediate",
  threshold: null,
  durationDays: 14,
  changeDays: 14,
};
window.program = {
  currency: "RUB",
  timeZone: "Europe/Moscow",
  status: "draft",
  defaults: terms,
  draft: terms,
  published: null,
  selectedNames: {},
  revision: 1,
};
window.items = [
  ["granola", "Гранола"],
  ["milk", "Молоко 3,2%"],
  ["curd", "Творог 5%"],
  ["yogurt", "Йогурт греческий"],
  ["bread", "Хлеб на закваске"],
  ["croissant", "Круассан"],
].map(([productId, name]) => ({ productId, name, variants: [] }));
createRoot(document.querySelector("#root")).render(<SellerScreen />);
