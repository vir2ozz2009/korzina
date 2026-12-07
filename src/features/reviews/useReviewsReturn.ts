import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
export function useReviewsReturn() {
  const client = useQueryClient();
  useEffect(() => {
    let frame = 0;
    const sync = () => {
      if (document.visibilityState !== "visible") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(
        () =>
          void client.invalidateQueries({
            predicate: (q) =>
              q.queryKey[0] === "seller-reviews" ||
              (q.queryKey[0] === "seller-catalog" && q.queryKey[2] === "products") ||
              (q.queryKey[0] === "shop" &&
                [
                  "reviews",
                  "offers",
                  "product-list",
                  "catalog-search",
                  "shopping-search",
                  "favorites",
                  "product",
                ].includes(String(q.queryKey[2]))),
          }),
      );
    };
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [client]);
}
