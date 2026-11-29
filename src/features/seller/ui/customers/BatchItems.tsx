import { useInfiniteQuery } from "@tanstack/react-query";
import { Button } from "../../../../ui/Button";
import { sellerCustomerUrl } from "../../customer-api";
import { sellerHttp } from "../../http";

export function BatchItems({ store, id, revocation }: { store: string; id: string; revocation?: boolean }) {
  const query = useInfiniteQuery({
    queryKey: ["seller-personal-offers", store, "batch-items", id, revocation],
    initialPageParam: undefined as string | undefined,
    retry: false,
    queryFn: async ({
      pageParam,
      signal,
    }): Promise<{
      items: { recipientId?: string; offerId?: string; state: string; error: string | null }[];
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
      {query.isError && <p role="alert">Не удалось загрузить результат. {query.error.message}</p>}
      {query.data?.pages
        .flatMap((page) => page.items)
        .map((item) => (
          <p key={item.recipientId ?? item.offerId}>
            {(item.recipientId ?? item.offerId)?.slice(0, 6)} · {item.state}
            {item.error ? ` · ${item.error}` : ""}
          </p>
        ))}
      {query.hasNextPage && (
        <Button full variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          Показать ещё
        </Button>
      )}
    </div>
  );
}
