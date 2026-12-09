import { materialRouteEntries } from "./material-routes";
export const catalogRoutes = [
  ["/seller/reviews", "Отзывы", true],
  ["/seller/products", "Товары", true],
  ["/seller/product-order", "Порядок товаров", false],
  ["/seller/products/new", "Новый товар", false],
  ["/seller/products/$id", "Редактировать товар", false],
  ["/seller/categories", "Категории", true],
  ["/seller/categories/new", "Новая категория", false],
  ["/seller/categories/$id", "Редактировать категорию", false],
  ["/seller/brands", "Бренды", true],
  ["/seller/brands/new", "Новый бренд", false],
  ["/seller/brands/$id", "Редактировать бренд", false],
  ...materialRouteEntries,
  ["/seller/showcase", "Витрина", false],
  ["/seller/showcase/categories", "Категории", false],
  ["/seller/showcase/categories/new", "Новая категория", false],
  ["/seller/showcase/categories/$id", "Категория", false],
] as const;
