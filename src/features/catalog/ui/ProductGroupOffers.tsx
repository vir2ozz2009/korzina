import { useNavigate } from "@tanstack/react-router";
import { Package, Ticket } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useToast } from "../../../app/shell/ToastProvider";
import { buyerSessionEpoch } from "../../../shared/buyer-session-epoch";
import type { CatalogGroupPromo } from "../../../shared/contracts/catalog";
import { HttpError } from "../../../shared/http-error";
import { shopKey } from "../../../shared/shop-api";
import { Price } from "../../../ui/Price";
import { useAddPromoItems, useCart, useCartRecalculating } from "../../cart";
import { type BundleAttempt, readBundleAttempt, saveBundleAttempt } from "../bundle-attempt";

export function ProductGroupOffers({
  offers,
  currency,
  variantId,
  max,
}: {
  offers: CatalogGroupPromo[];
  currency: string;
  variantId: string;
  max: number;
}) {
  const cart = useCart(),
    busyCart = useCartRecalculating(),
    notify = useToast(),
    navigate = useNavigate();
  const mutation = useAddPromoItems(notify);
  const [attempt, setAttempt] = useState(readBundleAttempt);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const epoch = buyerSessionEpoch(),
    scope = useRef(epoch);
  useEffect(() => {
    if (scope.current !== epoch) {
      scope.current = epoch;
      setAttempt(readBundleAttempt());
    }
  }, [epoch]);
  const quantity = cart.confirmedCart?.lines.find((line) => line.variantId === variantId)?.quantity ?? 0;
  const blocked = !cart.confirmedCart || busyCart || busy || cart.query.isFetching;
  async function add(need?: number) {
    if (lock.current || blocked || scope.current !== buyerSessionEpoch()) return;
    lock.current = true;
    setBusy(true);
    const run = async () => {
      const pending = readBundleAttempt() ?? attempt;
      const value: BundleAttempt | undefined =
        pending ??
        (need && cart.confirmedCart
          ? {
              input: { addItems: [{ variantId, quantity: need }], expectedRevision: cart.confirmedCart.revision },
              key: crypto.randomUUID(),
              startedAt: Date.now(),
            }
          : undefined);
      if (!value) return;
      if (!saveBundleAttempt(value)) {
        notify("Не удалось сохранить добавление. Проверьте настройки браузера");
        return;
      }
      setAttempt(value);
      if (Date.now() - value.startedAt >= 86400000) {
        notify("Проверьте корзину перед новым добавлением");
        return;
      }
      const epoch = buyerSessionEpoch();
      try {
        await mutation.mutateAsync(value);
        if (epoch !== buyerSessionEpoch()) return;
        saveBundleAttempt();
        setAttempt(undefined);
      } catch (error) {
        if (epoch !== buyerSessionEpoch()) return;
        if (error instanceof HttpError && error.status < 500 && error.status !== 429) {
          saveBundleAttempt();
          setAttempt(undefined);
        } else notify("Результат добавления пока неизвестен. Проверьте ещё раз.");
      }
    };
    try {
      if (navigator.locks) await navigator.locks.request(`korzina:${shopKey}:bundle-add`, run);
      else await run();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (attempt)
    return (
      <div className="b2-offer b2-nplusm">
        <Ticket />
        <div className="b2-offer-copy" role="status">
          Результат добавления пока неизвестен
        </div>
        <button type="button" disabled={blocked} onClick={() => void add()}>
          Проверить результат
        </button>
      </div>
    );
  return (
    <>
      {offers
        .filter((offer) => offer.type !== "bundle" || !offer.code)
        .map((offer) => {
          if (offer.type === "gift") {
            const need = Math.max(0, offer.buy + offer.gift - quantity),
              short = need > Math.max(0, max - quantity);
            return (
              <div className="b2-offer b2-nplusm" key={offer.id}>
                <Ticket />
                <div className="b2-offer-copy">
                  {offer.buy + offer.gift} по цене {offer.buy}
                  {short && need > 0 && <small>Не хватает товара для акции</small>}
                  {quantity >= offer.buy + offer.gift && <small>В корзине {quantity} шт.</small>}
                </div>
                {need > 0 && (
                  <button type="button" disabled={short || blocked || !!attempt} onClick={() => void add(need)}>
                    Добавить ещё {need} шт.
                  </button>
                )}
              </div>
            );
          }
          return (
            <div className="b2-offer b2-auto-bundle" key={offer.id}>
              <Package />
              <div className="b2-offer-copy">
                {offer.name} —{" "}
                <Price
                  amountMinor={offer.priceMinor}
                  oldMinor={offer.comparisonMinor}
                  currency={currency}
                  size="label"
                />
                {offer.limit !== undefined && <small>Не больше {offer.limit} на заказ</small>}
              </div>
              <button
                type="button"
                onClick={() =>
                  void navigate({ to: "/bundles", search: (previous) => ({ shop: previous.shop, offer: offer.id }) })
                }
              >
                Набор ›
              </button>
            </div>
          );
        })}
    </>
  );
}
