import type { ReactNode } from "react";
import type { CatalogCategorySize } from "../../../shared/contracts/catalog";
import { BrandTile } from "../../../ui/BrandTile";
import { CategoryCard } from "../../../ui/CategoryCard";
import { HomeSectionHeader } from "../../../ui/HomeSectionHeader";
import { ProductTile, type ProductTileProps } from "../../../ui/ProductTile";
import type { ProductImageValue } from "../../../ui/product-image";
import { useFittingRail } from "../../../ui/useFittingRail";

export interface HomeViewProps {
  onAllProducts?: () => void;
  allProductsHref?: string;
  categories: { id: string; name: string; image?: ProductImageValue; tileSize?: CatalogCategorySize }[];
  products: (ProductTileProps & { id: string })[];
  moreProducts?: ReactNode;
  banners?: ReactNode;
  quick?: ReactNode;
  collections?: ReactNode;
  brands: { id: string; name: string; image?: ProductImageValue | null }[];
}

export function HomeView({
  categories,
  banners,
  quick,
  collections,
  products,
  brands,
  moreProducts,
  onAllProducts,
  allProductsHref,
}: HomeViewProps) {
  const categoryRail = useFittingRail(categories.length);
  const brandRail = useFittingRail(brands.length);
  return (
    <div className="home14 home-cat space-y-3">
      {banners}
      {quick}
      {categories.length > 0 && (
        <section className="space-y-2">
          <HomeSectionHeader title="Категории" href="/categories" />
          <nav
            {...categoryRail}
            data-scroll-restoration-id="home-categories"
            className="home-fitting-rail category-rail flex min-w-0 gap-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [container-type:inline-size] [&::-webkit-scrollbar]:hidden [&>.category-card]:w-[calc((100%_-_2rem)/4.4)]"
            aria-label="Категории"
          >
            {categories.map((category) => (
              <CategoryCard key={category.id} {...category} href={`/c/${encodeURIComponent(category.id)}`} />
            ))}
          </nav>
        </section>
      )}
      {collections}
      <section className="space-y-3">
        <HomeSectionHeader title="Товары" href={allProductsHref} onClick={onAllProducts} />
        <div className="grid grid-cols-2 gap-3">
          {products.map(({ id, ...product }) => (
            <ProductTile key={id} {...product} />
          ))}
        </div>
        {moreProducts}
      </section>
      {brands.length > 0 && (
        <section className="space-y-2 pb-6">
          <HomeSectionHeader title="Бренды" href="/brands" />
          <div
            {...brandRail}
            data-scroll-restoration-id="home-brands"
            className="home-fitting-rail is-brand flex gap-2 overflow-x-auto"
          >
            {brands.map((brand) => (
              <BrandTile
                key={brand.id}
                name={brand.name}
                href={`/b/${encodeURIComponent(brand.id)}`}
                image={brand.image ?? null}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
