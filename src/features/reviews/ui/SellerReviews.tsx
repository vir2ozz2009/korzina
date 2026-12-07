import { ChevronRight, X } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { errorKind } from "../../../shared/http-error";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Chip } from "../../../ui/Chip";
import { Stars } from "../../../ui/RatingStars";
import { SearchField } from "../../../ui/SearchField";
import { SkeletonBlock } from "../../../ui/SkeletonBlock";
import type { CatalogFrame } from "../../seller";
import { useCatalogNav } from "../../seller";
import { useReviewAccess } from "../access";
import { useReviewSettings, useSellerReviews } from "../api";
import { ReviewLoadError, reviewDate } from "./ReviewParts";
import { ReviewSettings } from "./ReviewSettings";
import { SellerReview } from "./SellerReview";
export function SellerReviews({ store, account, frame }: { store: string; account: string; frame: CatalogFrame }) {
  const allowed = useReviewAccess(store);
  const nav = useCatalogNav(store),
    settings = useReviewSettings(store, account, allowed);
  const product = nav.params.get("product") ?? "",
    search = nav.params.get("q") ?? "",
    filter = nav.params.get("filter") ?? "all";
  const query = useSellerReviews(store, account, useDeferredValue(search), product, filter, allowed);
  const [selected, setSelected] = useState<string>();
  const items = [...new Map(query.data?.pages.flatMap((p) => p.items).map((r) => [r.id, r]) ?? []).values()];
  const update = (values: Record<string, string>) =>
    nav.open("/seller/reviews", { product, q: search, filter, ...values }, true);
  const access =
    (settings.isError && errorKind(settings.error) === "access") ||
    (query.isError && errorKind(query.error) === "access");
  if (!allowed || access) return frame(<p>Нет доступа к отзывам</p>);
  return frame(
    <div className="r143-stack flex min-w-0 flex-col gap-3 r143-seller">
      <Card className="r143-settings">
        {settings.isError ? (
          <div className="r143-message flex flex-col items-center gap-3 px-2 py-6 text-center">
            <p>Не удалось загрузить настройки</p>
            <Button variant="secondary" onClick={() => void settings.refetch()}>
              Повторить
            </Button>
          </div>
        ) : settings.data ? (
          <ReviewSettings store={store} account={account} settings={settings.data} />
        ) : (
          <SkeletonBlock className="h-32" />
        )}
      </Card>
      <SearchField label="Поиск по товару" value={search} onChange={(q) => update({ q })} />
      {product && (
        <div>
          <Chip selected onClick={() => update({ product: "" })}>
            {nav.params.get("productName") ?? items.find((r) => r.productId === product)?.name ?? "Товар"}{" "}
            <X size={14} className="inline" />
          </Chip>
        </div>
      )}
      {settings.data?.enabled && settings.data.comments ? (
        <div className="r143-wrap flex flex-wrap items-center gap-2">
          {(
            [
              ["all", "Все"],
              ["visible", "Видимые"],
              ["hidden", "Скрытые"],
            ] as const
          ).map(([value, label]) => (
            <Chip key={value} selected={filter === value} onClick={() => update({ filter: value })}>
              {label}
            </Chip>
          ))}
        </div>
      ) : (
        settings.data && (
          <p className="text-meta text-muted-foreground">
            {!settings.data.enabled ? "Отзывы выключены магазином" : "Комментарии видны только магазину"}
          </p>
        )
      )}
      {query.isPending && <SkeletonBlock className="h-32" />}
      {query.isError && !query.isFetchNextPageError ? (
        <ReviewLoadError retry={() => void query.refetch()} />
      ) : (
        <>
          {items.map((row) => (
            <button
              type="button"
              className="r143-seller-row grid w-full min-w-0 gap-2.5 rounded-xl bg-card p-4 text-left"
              key={row.id}
              onClick={() => setSelected(row.id)}
            >
              <div className="r143-between flex min-w-0 items-center justify-between gap-3 [&>h3]:min-w-0 [&>h3]:flex-1">
                <h3 className="text-label">{row.name}</h3>
                <ChevronRight size={20} />
              </div>
              <div className="r143-between flex min-w-0 items-center justify-between gap-3 [&>h3]:min-w-0 [&>h3]:flex-1">
                <p className="text-small text-muted-foreground">
                  {row.pack} · {reviewDate(row.buyerUpdatedAt)}
                </p>
                <Stars value={row.stars} />
              </div>
              {row.comment && <p className="r143-text whitespace-pre-wrap wrap-anywhere text-body">{row.comment}</p>}
              <span className="r143-status text-small text-muted-foreground">
                {!row.comment
                  ? "Без комментария"
                  : !settings.data?.enabled || !settings.data.comments || row.hidden
                    ? "Комментарий скрыт"
                    : "Комментарий виден"}
              </span>
            </button>
          ))}
          {!query.isPending && !items.length && (
            <div className="r143-message flex flex-col items-center gap-3 px-2 py-6 text-center">
              <p>{search || product || filter !== "all" ? "Отзывы не найдены" : "Пока нет отзывов"}</p>
              {(search || product || filter !== "all") && (
                <Button variant="secondary" onClick={() => update({ q: "", product: "", filter: "all" })}>
                  Сбросить фильтры
                </Button>
              )}
            </div>
          )}
        </>
      )}
      {query.isFetchNextPageError && <ReviewLoadError next retry={() => void query.fetchNextPage()} />}
      {query.hasNextPage && !query.isFetchNextPageError && (
        <Button variant="secondary" full loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          Показать ещё
        </Button>
      )}
      {selected && (
        <SellerReview
          store={store}
          account={account}
          id={selected}
          settings={settings.data}
          close={() => setSelected(undefined)}
        />
      )}
    </div>,
    undefined,
    { title: "Отзывы", onBack: () => nav.leave("/seller/products") },
  );
}
