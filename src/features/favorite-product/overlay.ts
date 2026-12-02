import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { bootstrap } from "../../app/bootstrap";
import { HttpError } from "../../shared/http-error";
import { fromBasisPoints } from "../../shared/money";
import { shopKey } from "../../shared/shop-api";
import { useContact } from "../contact";
import { favoriteKey, type Prices, RateLimit, useFavoritePrices, usePublicTerms } from "./api";
import { observeFavoriteScope } from "./attempt";

export function useFavoriteRefresh(boundary: number | null | undefined, enabled: boolean, listen = true) {
  const client = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      if (document.visibilityState === "visible")
        void client.invalidateQueries({
          queryKey: favoriteKey,
          predicate: ({ state }) =>
            !(state.error instanceof HttpError && [401, 403].includes(state.error.status)) &&
            !(state.error instanceof RateLimit && state.error.until > Date.now()),
        });
    };
    let timer: number | undefined;
    function schedule(at: number) {
      const delay = at - Date.now() + 100;
      timer = window.setTimeout(
        delay > 2147483647 ? () => schedule(at) : refresh,
        Math.max(100, Math.min(2147483647, delay)),
      );
    }
    if (boundary && boundary > Date.now()) schedule(boundary);
    if (listen) {
      document.addEventListener("visibilitychange", refresh);
      window.addEventListener("korzina:pricing", refresh);
    }
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("korzina:pricing", refresh);
    };
  }, [client, boundary, enabled, listen]);
}
export function useShopPrices(enabled: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (enabled && observeFavoriteScope("buyer", shopKey))
      qc.removeQueries({
        predicate: (q) => q.queryKey[0] === "shop" && q.queryKey[1] !== shopKey && q.queryKey[2] === "favorite-product",
      });
  }, [enabled, qc]);
  const terms = usePublicTerms(enabled);
  const published = enabled && !!terms.data?.program && !terms.isError;
  const contact = useContact(published);
  const personal = published && !!contact.data?.telegramLinked && !contact.isError;
  const prices = useFavoritePrices(personal);
  const result = personal && !prices.isError ? prices.data : undefined;
  useFavoriteRefresh(result?.favoriteProduct?.nextChangeAt, enabled && !!bootstrap?.features.favoriteProduct);
  return result;
}
export function favoriteOffer(prices: Prices | undefined, id: string, variantId: string) {
  const meta = prices?.favoriteProduct;
  const v = prices?.product?.productId === id ? prices.product.variants.find((v) => v.id === variantId) : undefined;
  const selected =
    meta?.activeProductId === id
      ? "Ваш любимый товар"
      : meta?.futureProductId === id && !prices?.futureUnavailable && prices?.futureStartAt && prices.timeZone
        ? "Будет любимым с " +
          new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: prices.timeZone }).format(
            prices.futureStartAt,
          )
        : meta?.currentProductId === id && !prices?.currentUnavailable
          ? "Любимый товар · срок закончился"
          : undefined;
  return {
    selected,
    price: v ? { amountMinor: v.expectedMinor, oldMinor: v.baseMinor } : undefined,
    reason:
      v?.reason === "favorite" && meta
        ? `Любимый товар −${fromBasisPoints(meta.rateBps)}%`
        : v?.reason === "sale"
          ? "Цена по акции"
          : undefined,
  };
}
