import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { Header } from "../../../app/shell/Header";
import { useToast } from "../../../app/shell/ToastProvider";
import { CatalogTemplate } from "../../../app/templates/CatalogTemplate";
import { buyerSessionEpoch } from "../../../shared/buyer-session-epoch";
import type { StorefrontBundle } from "../../../shared/contracts/storefront-offers";
import { HttpError } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { shopKey } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { EmptyState } from "../../../ui/EmptyState";
import { Price } from "../../../ui/Price";
import { ProductImage } from "../../../ui/ProductImage";
import { useAddPromoItems, useCart, useCartRecalculating } from "../../cart";
import { type BundleAttempt, readBundleAttempt, saveBundleAttempt } from "../bundle-attempt";
import { useBundles } from "../storefront-offers-api";
export function BundlesScreen() {
  const query = useBundles();
  const { offer: target } = useSearch({ from: "/bundles" });
  const positioned = useRef<string | undefined>(undefined);
  const cart = useCart();
  const busyCart = useCartRecalculating();
  const notify = useToast();
  const mutation = useAddPromoItems(notify);
  const navigate = useNavigate();
  const client = useQueryClient();
  const [attempt, setAttempt] = useState(readBundleAttempt);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const conflict = query.error instanceof HttpError && query.error.code === "VERSION_CONFLICT";
  useEffect(() => {
    if (!target || positioned.current === target || !query.data || query.isFetching) return;
    if (items.some((item) => item.id === target)) {
      document.getElementById(`bundle:${target}`)?.scrollIntoView({ block: "start" });
      positioned.current = target;
    } else if (query.hasNextPage && !query.isFetchNextPageError) void query.fetchNextPage({ cancelRefetch: false });
    else if (!query.hasNextPage && !query.isError) {
      positioned.current = target;
      notify("Акция больше недоступна");
    }
  }, [
    target,
    items,
    query.data,
    query.isFetching,
    query.hasNextPage,
    query.isFetchNextPageError,
    query.isError,
    query.fetchNextPage,
    notify,
  ]);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !query.hasNextPage || query.isFetchingNextPage || query.isFetchNextPageError) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void query.fetchNextPage({ cancelRefetch: false });
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [query.hasNextPage, query.isFetchingNextPage, query.isFetchNextPageError, query.fetchNextPage]);
  useEffect(() => {
    const update = () => setAttempt(readBundleAttempt());
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, []);
  async function send(value: BundleAttempt, expected?: StorefrontBundle) {
    const epoch = buyerSessionEpoch();
    setAttempt(value);
    saveBundleAttempt(value);
    if (Date.now() - value.startedAt >= 86400000) {
      notify("Проверьте корзину перед новым добавлением");
      return;
    }
    try {
      await mutation.mutateAsync(value);
      if (epoch !== buyerSessionEpoch()) return;
      saveBundleAttempt();
      setAttempt(undefined);
      const fresh = await query.refetch();
      const current = expected && fresh.data?.pages.flatMap((p) => p.items).find((b) => b.id === expected.id);
      notify(
        expected && (!current || JSON.stringify(current) !== JSON.stringify(expected))
          ? "Условия набора изменились"
          : "Набор добавлен",
      );
    } catch (error) {
      if (epoch !== buyerSessionEpoch()) return;
      if (error instanceof HttpError && error.status < 500 && error.status !== 429) {
        saveBundleAttempt();
        setAttempt(undefined);
        void query.refetch();
      } else notify("Результат добавления пока неизвестен. Проверьте ещё раз.");
    }
  }
  async function act(bundle?: StorefrontBundle) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    const run = async () => {
      const pending = readBundleAttempt() ?? attempt;
      if (pending) {
        await send(pending);
        return;
      }
      if (!bundle || !cart.query.data || busyCart) return;
      const fresh = await query.refetch();
      if (fresh.isError) return;
      const current = fresh.data?.pages.flatMap((p) => p.items).find((b) => b.id === bundle.id);
      if (!current || JSON.stringify(current) !== JSON.stringify(bundle)) {
        notify("Условия набора изменились");
        return;
      }
      await send(
        {
          key: crypto.randomUUID(),
          startedAt: Date.now(),
          input: {
            addItems: current.components.map(({ variantId, quantity }) => ({ variantId, quantity })),
            expectedRevision: cart.query.data.revision,
          },
        },
        current,
      );
    };
    try {
      if (navigator.locks) await navigator.locks.request(`korzina:${shopKey}:bundle-add`, run);
      else await run();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <CatalogTemplate
      title="Наборы"
      header={
        <div className="r2-header">
          <Header title="Наборы" titleClassName="r2-title" headingLevel={1} />
        </div>
      }
      layout="list"
      state={{ query, empty: false }}
    >
      {attempt && (
        <div role="status" className="r2-offers-result">
          <p>Результат добавления пока неизвестен</p>
          <Button loading={busy} onClick={() => void act()}>
            Проверить результат
          </Button>
        </div>
      )}
      <section className="r2-offers-bundles">
        {!items.length && (
          <EmptyState
            title="Наборов пока нет"
            action="В каталог"
            onAction={() => void navigate({ to: "/categories" })}
          />
        )}
        {items.map((bundle) => {
          const applied = cart.query.data?.adjustments.find((a) => a.sourceId === bundle.id)?.groups?.count ?? 0;
          const limitReached = bundle.limit !== null && applied >= bundle.limit;
          const amount = limitReached ? bundle.comparisonMinor : bundle.priceMinor;
          const saving = limitReached ? 0 : bundle.comparisonMinor - bundle.priceMinor;
          return (
            <article key={bundle.id} id={`bundle:${bundle.id}`} className="r2-offers-bundle scroll-mt-24">
              <div className="r2-offers-bundle-heading">
                <h2>{bundle.name}</h2>
                {saving > 0 && <span className="r2-offers-saving">−{formatMinor(saving, bundle.currency)}</span>}
              </div>
              <div className="r2-offers-components" data-scroll-restoration-id={`bundle:${bundle.id}`}>
                {bundle.components.map((c, i) => (
                  <Fragment key={c.variantId}>
                    {i > 0 && <Plus size={16} />}
                    <button
                      type="button"
                      className="r2-offers-component"
                      onClick={() =>
                        void navigate({
                          to: "/p/$id",
                          params: { id: c.productId },
                          search: (p) => ({ shop: p.shop, variant: c.variantId }),
                        })
                      }
                    >
                      <ProductImage image={c.image} alt={c.name} />
                      <span className="r2-offers-component-name">{c.name}</span>
                      <span className="r2-offers-component-unit">
                        {c.unit}
                        {c.quantity > 1 ? ` × ${c.quantity}` : ""}
                      </span>
                    </button>
                  </Fragment>
                ))}
              </div>
              <div className="r2-offers-bundle-copy">
                {limitReached ? (
                  <p className="r2-offers-explanation">Лимит цены набора достигнут</p>
                ) : bundle.betterAutomatic ? (
                  <p className="r2-offers-explanation">Скидка магазина выгоднее</p>
                ) : null}
                <div className="r2-offers-buy-row">
                  <div className="r2-offers-buy-copy">
                    <div className="r2-offers-price">
                      <Price
                        amountMinor={amount}
                        oldMinor={saving > 0 ? bundle.comparisonMinor : undefined}
                        currency={bundle.currency}
                        size="title-3"
                      />
                    </div>
                    {bundle.limit !== null && <p className="r2-offers-limit">Не больше {bundle.limit} на заказ</p>}
                  </div>
                  <Button
                    disabled={!!attempt || busyCart || query.isFetching || query.isError || !cart.query.data}
                    loading={busy}
                    onClick={() => void act(bundle)}
                  >
                    Добавить
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </section>
      {query.isFetchNextPageError && (
        <Button
          onClick={() =>
            conflict
              ? void client.resetQueries({ queryKey: ["shop", shopKey, "storefront-offers", "bundles"], exact: true })
              : void query.fetchNextPage({ cancelRefetch: false })
          }
        >
          {conflict ? "Обновить список" : "Повторить"}
        </Button>
      )}
      {query.isFetchingNextPage && <p role="status">Загрузка…</p>}
      <div ref={sentinel} className="r2-offers-next" />
    </CatalogTemplate>
  );
}
