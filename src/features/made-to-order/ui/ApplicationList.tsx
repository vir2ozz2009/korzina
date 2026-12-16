import { useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { ProductImage } from "../../../ui/ProductImage";
import { useApplications } from "../api";
export function ApplicationList({ store, filter = "all" }: { store?: string; filter?: string }) {
  const query = useApplications(store, filter),
    navigate = useNavigate();
  if (query.isPending) return <p role="status">Загружаем заявки…</p>;
  if (query.isError)
    return (
      <Button variant="ghost" onClick={() => void query.refetch()}>
        Не удалось загрузить. Повторить
      </Button>
    );
  return (
    <div className="made-order m-orders">
      {query.data.pages
        .flatMap((page) => page.items)
        .map((row) => (
          <Card key={row.id}>
            <button
              type="button"
              className="m-row"
              onClick={() =>
                void navigate({
                  to: store ? "/seller/applications/$id" : "/applications/$id",
                  params: { id: row.id },
                  search: store ? { store } : {},
                })
              }
            >
              <ProductImage image={row.image} alt={row.name} className="thumb" />
              <span className="grow">
                <strong>{row.name} · Обсуждение</strong>
              </span>
              <ChevronRight size={18} />
            </button>
          </Card>
        ))}
      {query.hasNextPage && (
        <Button variant="ghost" onClick={() => void query.fetchNextPage()}>
          Ещё
        </Button>
      )}
    </div>
  );
}
