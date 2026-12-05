import { CategoryRail } from "../../ui/CategoryRail";
import { CategoryTile } from "../../ui/CategoryTile";
import { berryPhoto, croissantPhoto, milkPhoto, tomatoPhoto } from "./kit-mock";
export function CategoriesKit() {
  const categories = [
    { name: "Выпечка", image: croissantPhoto },
    { name: "Фрукты и ягоды", image: berryPhoto },
    { name: "Овощи и зелень", image: tomatoPhoto },
    { name: "Молочное", image: milkPhoto },
    { name: "Без фото" },
  ];
  return (
    <section id="kit-product-categories" aria-label="Лента категорий" className="space-y-3">
      <h2 className="px-2 text-title-2">Категории</h2>
      <CategoryRail>
        {categories.map((category) => (
          <CategoryTile key={category.name} {...category} href="#product-example" />
        ))}
      </CategoryRail>
    </section>
  );
}
