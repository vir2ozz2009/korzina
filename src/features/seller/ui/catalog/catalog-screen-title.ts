export function catalogScreenTitle(type: string, id?: string, sectionTitle?: string) {
  return type === "collections" || type === "banners"
    ? type === "collections"
      ? "Подборки"
      : "Баннеры"
    : type === "showcase"
      ? "Витрина"
      : !id
        ? (sectionTitle ?? "Товары")
        : type === "products"
          ? id === "new"
            ? "Новый товар"
            : "Редактировать товар"
          : type === "categories"
            ? id === "new"
              ? "Новая категория"
              : "Редактировать категорию"
            : id === "new"
              ? "Новый бренд"
              : "Редактировать бренд";
}

export const catalogSections = [
  ["products", "Товары"],
  ["categories", "Категории"],
  ["brands", "Бренды"],
] as const;
