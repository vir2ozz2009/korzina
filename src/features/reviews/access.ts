import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { buyerSessionEpoch } from "../../shared/buyer-session-epoch";
import { shopKey } from "../../shared/shop-api";

const states = new Map<string, { allowed: boolean; generation: number }>(),
  listeners = new Set<() => void>();
const boundary = (store?: string) => (store ? `seller:${store}` : `buyer:${shopKey}:${buyerSessionEpoch()}`);
export const reviewAccessGeneration = (store?: string) => states.get(boundary(store))?.generation ?? 0;
export function recordReviewAccess(store: string | undefined, allowed: boolean) {
  const key = boundary(store),
    previous = states.get(key);
  if (previous?.allowed === allowed) return;
  states.set(key, { allowed, generation: (previous?.generation ?? 0) + (allowed ? 0 : 1) });
  for (const listener of listeners) listener();
}
export function useReviewAccess(store?: string) {
  const client = useQueryClient();
  const allowed = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => states.get(boundary(store))?.allowed !== false,
  );
  useEffect(() => {
    if (allowed) return;
    client.removeQueries({ queryKey: store ? ["seller-reviews", store] : ["shop", shopKey, "reviews", "own"] });
    try {
      for (const key of Object.keys(sessionStorage))
        if (key.startsWith(`korzina:reviews:${store ? `seller:${store}` : `buyer:${shopKey}:${buyerSessionEpoch()}`}:`))
          sessionStorage.removeItem(key);
    } catch {}
  }, [allowed, client, store]);
  return allowed;
}
