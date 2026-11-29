import { useInfiniteQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import { Button } from "../../../../ui/Button";
import { sellerCustomerUrl } from "../../customer-api";
import { sellerHttp } from "../../http";
import { rememberBatchResult } from "./batch-result-navigation";

export function BatchItems({ store, id, revocation }: { store: string; id: string; revocation?: boolean }) {
  const navigate = useNavigate();
  const query = useInfiniteQuery({
    queryKey: ["seller-personal-offers", store, "batch-items", id, revocation],
    initialPageParam: undefined as string | undefined,
    retry: false,
    queryFn: async ({
      pageParam,
      signal,
    }): Promise<{
      items: {
        recipientId?: string | null;
        recipientName?: string | null;
        offerId?: string | null;
        state: string;
        error: string | null;
      }[];
      nextCursor: string | null;
    }> => {
      const path = revocation
        ? `personal-offers/batch-revocations/${encodeURIComponent(id)}/items`
        : `personal-offers/batches/${encodeURIComponent(id)}/items`;
      const url = sellerCustomerUrl(store, path);
      if (pageParam) url.searchParams.set("cursor", pageParam);
      return (await sellerHttp(url, { signal, cache: "no-store" })).json();
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  return (
    <div className="space-y-2">
      {query.isPending && <p role="status">Загружаем результаты…</p>}
      {query.isError && (
        <p role="alert">
          Не удалось загрузить результат. {query.error.message}{" "}
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Повторить
          </Button>
        </p>
      )}
      {query.data?.pages
        .flatMap((page) => page.items)
        .map((item) => {
          const state =
            item.state === "issued"
              ? "Выдано"
              : item.state === "revoked"
                ? "Отозвано"
                : item.state === "failed"
                  ? revocation
                    ? "Не отозвано"
                    : "Не выдано"
                  : "Ожидает";
          const label = `${item.recipientName || "Покупатель"} · #${(item.recipientId ?? item.offerId ?? "").slice(0, 6)} · ${state}${item.error ? ` · ${item.error}` : ""}`;
          return item.offerId && !revocation ? (
            <button
              key={item.offerId}
              type="button"
              className="block min-h-11 text-left text-primary-text wrap-anywhere"
              onClick={() => {
                const path = `/seller/personal-offers/${encodeURIComponent(item.offerId ?? "")}`;
                const source = window.location.pathname + window.location.search;
                rememberCustomerSource(path, source);
                rememberBatchResult(source, id);
                void navigate({
                  to: "/seller/personal-offers/$id",
                  params: { id: item.offerId ?? "" },
                  search: { store },
                });
              }}
            >
              {label} · открыть
            </button>
          ) : (
            <p key={item.recipientId}>{label}</p>
          );
        })}
      {query.hasNextPage && (
        <Button full variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          Показать ещё
        </Button>
      )}
    </div>
  );
}
