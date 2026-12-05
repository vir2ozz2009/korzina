import { useNavigate, useParams } from "@tanstack/react-router";
import { Header } from "../../../app/shell/Header";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { CatalogTemplate } from "../../../app/templates/CatalogTemplate";
import { HttpError } from "../../../shared/http-error";
import { CollectionCard } from "../../../ui/CollectionCard";
import { EmptyState } from "../../../ui/EmptyState";
import { ProductList } from "../../catalog";
import { useCollections, usePublicCollection } from "../collection-api";
import { visual } from "../model";
export function CollectionsScreen() {
  const query = useCollections(),
    navigate = useNavigate();
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <CatalogTemplate
      title="Подборки"
      header={<Header title="Подборки" />}
      onLoadMore={query.hasNextPage ? () => void query.fetchNextPage() : undefined}
      loadingMore={query.isFetchingNextPage}
    >
      <div className="collections14 col-span-2 -mx-3 -mt-3 p-3">
        <QueryBoundary query={query} template="catalog">
          {() =>
            items.length ? (
              <div className="grid grid-cols-2 gap-2">
                {items.map((m) => (
                  <CollectionCard
                    large
                    key={m.id}
                    material={visual(m)}
                    onOpen={() => void navigate({ to: "/collections/$id", params: { id: m.id } })}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                title="Подборок пока нет"
                action="В каталог"
                onAction={() => void navigate({ to: "/catalog" })}
              />
            )
          }
        </QueryBoundary>
      </div>
    </CatalogTemplate>
  );
}
export function CollectionScreen() {
  const { id } = useParams({ strict: false }) as { id: string };
  const query = usePublicCollection(id),
    navigate = useNavigate();
  if (query.error instanceof HttpError && query.error.status === 404)
    return (
      <CatalogTemplate title="Подборка" layout="list">
        <EmptyState title="Подборка недоступна" action="В каталог" onAction={() => void navigate({ to: "/catalog" })} />
      </CatalogTemplate>
    );
  if (query.data && !query.isError) return <ProductList scope={`collection:${id}`} title={query.data.title} />;
  return (
    <CatalogTemplate title="Подборка">
      <QueryBoundary query={query} template="catalog">
        {() => null}
      </QueryBoundary>
    </CatalogTemplate>
  );
}
