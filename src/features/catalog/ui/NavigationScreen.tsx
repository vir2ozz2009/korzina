import { Link } from "@tanstack/react-router";
import { Header } from "../../../app/shell/Header";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { CatalogTemplate } from "../../../app/templates/CatalogTemplate";
import { Button } from "../../../ui/Button";
import { CollectionCard } from "../../../ui/CollectionCard";
import { EmptyState } from "../../../ui/EmptyState";
import { SectionPhoto } from "../../../ui/SectionPhoto";
import { materialVisual, useCollections } from "../../materials";
import { useProductList } from "../list-api";
import { CatalogTabs } from "./CatalogTabs";

export function NavigationScreen({ tab = "/categories" }: { tab?: "/categories" | "/brands" | "/collections" }) {
  const list = useProductList("all", undefined, tab !== "/collections");
  const collections = useCollections(tab === "/collections");
  const document = list.data?.pages[0];
  const query = tab === "/collections" ? collections : list;
  const items =
    tab === "/collections"
      ? (collections.data?.pages.flatMap((p) => p.items) ?? []).map((m) => ({
          id: m.id,
          name: m.title,
          image: null,
          material: materialVisual(m),
          href: `/collections/${encodeURIComponent(m.id)}`,
        }))
      : tab === "/brands"
        ? (document?.brands ?? [])
            .filter((b) => b.hasProducts)
            .map((b) => ({ ...b, href: `/b/${encodeURIComponent(b.id)}` }))
        : [
            { id: "all", name: "Все товары", image: null, href: "/catalog" },
            ...(document?.categories ?? [])
              .filter((c) => !c.parentId && c.hasProducts)
              .map((c) => ({ ...c, href: `/c/${encodeURIComponent(c.id)}` })),
          ];
  return (
    <CatalogTemplate
      title="Каталог"
      header={
        <div className="r2-header">
          <Header title="Каталог" titleClassName="r2-title" headingLevel={1} />
        </div>
      }
      layout="list"
      onLoadMore={
        tab === "/collections" && collections.hasNextPage ? () => void collections.fetchNextPage() : undefined
      }
      loadingMore={collections.isFetchingNextPage}
    >
      <section className="r2-directory">
        <CatalogTabs active={tab} />
        <QueryBoundary<unknown> query={query} template="catalog">
          {() =>
            items.length ? (
              <div>
                <div
                  className={`r2-section-grid ${tab === "/categories" ? "is-category" : tab === "/brands" ? "is-brand" : "is-collection"}`}
                  data-scroll-restoration-id={`directory:${tab}`}
                >
                  {items.map((c) => (
                    <Link
                      className="r2-section-tile [&_.collection34]:rounded-xl"
                      aria-label={c.name}
                      key={c.id}
                      to={c.href}
                      search={(p) => ({ shop: p.shop })}
                    >
                      {"material" in c ? (
                        <>
                          <CollectionCard material={c.material} showTitle={false} />
                          <span>{c.name}</span>
                        </>
                      ) : (
                        <>
                          <SectionPhoto image={c.image} brand={tab === "/brands"} all={c.id === "all"} />
                          <span>{c.name}</span>
                        </>
                      )}
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <EmptyState title="Здесь пока пусто" />
            )
          }
        </QueryBoundary>
      </section>
      {collections.isFetchNextPageError && tab === "/collections" && (
        <Button onClick={() => void collections.fetchNextPage()}>Повторить</Button>
      )}
    </CatalogTemplate>
  );
}
export function BrandsScreen() {
  return <NavigationScreen tab="/brands" />;
}
export function CollectionsDirectoryScreen() {
  return <NavigationScreen tab="/collections" />;
}
