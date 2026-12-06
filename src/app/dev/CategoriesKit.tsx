import { CategoryCard } from "../../ui/CategoryCard";
import { berryPhoto, croissantPhoto, milkPhoto, tomatoPhoto } from "./kit-mock";
export function CategoriesKit() {
  const categories = [
    { name: "Выпечка", image: croissantPhoto },
    { name: "Фрукты и ягоды", image: berryPhoto },
    { name: "Овощи и зелень", image: tomatoPhoto },
    { name: "Молочные", image: milkPhoto },
    { name: "Полуфабрикаты" },
  ];
  return (
    <section id="kit-product-categories" aria-label="Лента категорий" className="space-y-3">
      <h2 className="px-2 text-title-2">Категории</h2>
      <nav
        className="category-rail flex min-w-0 gap-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [container-type:inline-size] [&::-webkit-scrollbar]:hidden [&>.category-card]:w-[calc((100%_-_2rem)/4.4)]"
        aria-label="Категории"
      >
        {categories.map((category) => (
          <CategoryCard key={category.name} {...category} href="#product-example" />
        ))}
      </nav>
    </section>
  );
}
