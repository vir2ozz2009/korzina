import { useInfiniteQuery } from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import type { api } from "../../../../shared/api";
import { tableColumns } from "../../../../shared/contracts/seller-tables";
import { formatMinor } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { sellerHttp } from "../../http";
import { useTablesAccess } from "../../tables-api";

type History = InferResponseType<(typeof api.api.seller.tables.history)[":id"]["$get"], 200>;
export function ImportHistory({ store, id }: { store: string; id: string }) {
  const access = useTablesAccess(store);
  const display = (value: string | number | null, field: string) =>
    typeof value === "number" && ["price", "oldPrice"].includes(field) && access.data
      ? formatMinor(value, access.data.currency)
      : String(value ?? "—");
  const query = useInfiniteQuery({
    queryKey: ["seller-tables", store, "history", id],
    initialPageParam: -1,
    queryFn: async ({ pageParam, signal }) =>
      (
        await sellerHttp(
          `/api/seller/tables/history/${encodeURIComponent(id)}?${new URLSearchParams({ store, after: String(pageParam) })}`,
          { signal },
        )
      ).json<History>(),
    getNextPageParam: (page) => page.next,
    retry: false,
  });
  return (
    <QueryBoundary query={query} template="list">
      {() => (
        <div className="space-y-2">
          {query.data?.pages
            .flatMap((p) => p.changes)
            .map((c) => (
              <p key={`${c.row}:${c.field}`} className="text-small break-words">
                {c.name} · {c.unit} · {tableColumns[c.field]}: {display(c.current, c.field)} →{" "}
                {display(c.value, c.field)}
              </p>
            ))}
          {query.hasNextPage && (
            <Button variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
              Показать ещё
            </Button>
          )}
        </div>
      )}
    </QueryBoundary>
  );
}
