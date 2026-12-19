import { useEffect } from "react";
import type { Cart } from "../../../shared/contracts/cart";
import { isCartSnapshotChange } from "../snapshot";

export function usePromoRefresh(promo: Cart["promo"], refetch: (options: { cancelRefetch: boolean }) => unknown) {
  const nextChangeAt = promo?.nextChangeAt;
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void refetch({ cancelRefetch: false });
    };
    const storage = (event: StorageEvent) => {
      if (isCartSnapshotChange(event)) refresh();
    };
    window.addEventListener("storage", storage);
    window.addEventListener("korzina:pricing", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    let boundary: number | undefined;
    function schedule(at: number) {
      const delay = Math.max(250, at - Date.now() + 100);
      const maxDelay = 2 ** 31 - 1;
      boundary = delay > maxDelay ? window.setTimeout(() => schedule(at), maxDelay) : window.setTimeout(refresh, delay);
    }
    if (nextChangeAt) schedule(nextChangeAt);
    return () => {
      window.removeEventListener("storage", storage);
      window.removeEventListener("korzina:pricing", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.clearTimeout(boundary);
    };
  }, [nextChangeAt, refetch]);
}
