import { useEffect } from "react";
import type { Cart } from "../../../shared/contracts/cart";

export function usePromoRefresh(
  promo: Cart["promo"],
  refetch: (options: { cancelRefetch: boolean }) => unknown,
  favoriteProgram: boolean,
) {
  const nextChangeAt = promo?.nextChangeAt;
  const legacyPoll = !!promo && !favoriteProgram;
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void refetch({ cancelRefetch: false });
    };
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
    const interval = legacyPoll ? window.setInterval(refresh, 30_000) : undefined;
    return () => {
      window.removeEventListener("korzina:pricing", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.clearTimeout(boundary);
      window.clearInterval(interval);
    };
  }, [legacyPoll, nextChangeAt, refetch]);
}
