import { useInfiniteQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import { Avatar } from "../../../../ui/Avatar";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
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
        notification?: string;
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
    <section
      className={revocation ? "space-y-2" : "notify-results space-y-3"}
      aria-label="Результат отправки по получателям"
    >
      {!revocation && <h2 className="text-title-3">Уведомления в Telegram</h2>}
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
            <Card
              key={item.offerId}
              role="link"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.click();
              }}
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
              <div className="flex items-center gap-3">
                <Avatar name={item.recipientName || "Покупатель"} />
                <p className="text-body-lg">{item.recipientName || "Покупатель"}</p>
              </div>
              <p className="text-small text-muted-foreground">Предложение выдано</p>
              <p className={`text-label ${item.notification === "Отправлено" ? "text-status-success-foreground" : ""}`}>
                {item.notification}
              </p>
            </Card>
          ) : (
            <p key={item.recipientId}>{label}</p>
          );
        })}
      {query.hasNextPage && (
        <Button full variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          Показать ещё
        </Button>
      )}
    </section>
  );
}
