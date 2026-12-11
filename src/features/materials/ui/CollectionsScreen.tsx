import { useNavigate, useParams } from "@tanstack/react-router";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { CatalogTemplate } from "../../../app/templates/CatalogTemplate";
import { HttpError } from "../../../shared/http-error";
import { EmptyState } from "../../../ui/EmptyState";
import { ProductList } from "../../catalog";
import { usePublicCollection } from "../collection-api";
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
