import type { SellerProduct } from "../../../../shared/contracts/seller-catalog";
export type Step = "menu" | "pause" | "resume" | "stock" | "category" | "delete";
export const titles: Record<Step, string> = {
  menu: "Действия с товарами",
  pause: "Снять с продажи",
  resume: "Сколько есть?",
  stock: "Изменить остаток",
  category: "Перенести в категорию",
  delete: "Удалить товары?",
};
export const failures: Record<string, string> = {
  VERSION_CONFLICT: "Товар изменился",
  NOT_FOUND: "Товар удалён",
  STOCK_CHANGED: "Остаток изменился",
  VISIBILITY_REQUIRED: "Проверьте видимость товара и фасовок",
  STOCK_REQUIRED: "Укажите остаток",
};
export function stockVariants(row: SellerProduct, step: Step) {
  if (step === "stock") return row.variants;
  const visible = row.variants.filter((variant) => variant.visible);
  return row.status !== "hidden" && visible.every((variant) => variant.stock === 0) ? visible : [];
}
