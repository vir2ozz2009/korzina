import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { buyerSessionEpoch } from "../../shared/buyer-session-epoch";
import type { OwnReviews, ReviewOutcome } from "../../shared/contracts/reviews";
import { HttpError } from "../../shared/http-error";
import { shopKey } from "../../shared/shop-api";
import { type ReviewRequest, reviewsKey, useRefreshReviews } from "./api";

type Metadata = { key: string; order?: number; id?: string; action: string; expectedVersion: number | null };
type Input = { action: string; order?: number; id?: string; expectedVersion: number | null };
// Only command metadata survives reload, never the review or reply text.
export function useReviewCommand(scope: string, request: ReviewRequest, store?: string) {
  const side = scope.startsWith("seller:") ? "seller" : "buyer";
  const boundary = side === "seller" ? scope.split(":").slice(0, 3).join(":") : `buyer:${shopKey}`;
  const storageKey = `korzina:reviews:${side === "buyer" ? `${boundary}:${scope.slice(6)}` : scope}`;
  const [pending, setPending] = useState<Metadata | undefined>(() => {
    try {
      const boundaryKey = `korzina:reviews-scope:${side}`,
        old = sessionStorage.getItem(boundaryKey);
      if (old && old !== boundary)
        for (const name of Object.keys(sessionStorage))
          if (name.startsWith(`korzina:reviews:${side}:`)) sessionStorage.removeItem(name);
      sessionStorage.setItem(boundaryKey, boundary);
      return JSON.parse(sessionStorage.getItem(storageKey) ?? "null") ?? undefined;
    } catch {
      return undefined;
    }
  });
  const [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false),
    [unresolved, setUnresolved] = useState(false);
  const live = useRef<Input | undefined>(undefined),
    lock = useRef(false),
    refresh = useRefreshReviews(store);
  const generation = useRef(buyerSessionEpoch()),
    client = useQueryClient();
  function retain(meta?: Metadata) {
    setPending(meta);
    try {
      if (meta) sessionStorage.setItem(storageKey, JSON.stringify(meta));
      else sessionStorage.removeItem(storageKey);
    } catch {}
  }
  const denied = error instanceof HttpError && [401, 403].includes(error.status);
  const conflict = error instanceof HttpError && error.code === "VERSION_CONFLICT";
  async function perform<T extends Input>(input?: T) {
    if (lock.current || denied || conflict || (!input && !pending)) return false;
    const epoch = buyerSessionEpoch();
    if (!store && epoch !== generation.current) return false;
    if (!pending && !input) return false;
    let saved: Metadata | undefined;
    try {
      saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") ?? undefined;
    } catch {}
    if (saved && !pending) {
      setPending(saved);
      setUnresolved(true);
      return false;
    }
    const next = pending ?? {
      key: `r143.${Date.now()}.${crypto.randomUUID()}`,
      order: input?.order,
      id: input?.id,
      action: input?.action ?? "",
      expectedVersion: input?.expectedVersion ?? null,
    };
    if (!pending) live.current = input;
    retain(next);
    setBusy(true);
    lock.current = true;
    setError(undefined);
    try {
      let outcome: ReviewOutcome | null = null;
      let current: OwnReviews | null | undefined;
      if (pending) {
        const result = await request<{ outcome: ReviewOutcome | null; current?: OwnReviews | null }>("/result", next);
        outcome = result.outcome;
        if (!store) current = result.current;
      }
      if (!outcome) {
        if (!live.current) {
          await refresh();
          setUnresolved(true);
          return false;
        }
        const result = await request<{ outcome: ReviewOutcome; current?: OwnReviews | null }>(
          "",
          live.current,
          next.key,
        );
        outcome = result.outcome;
        if (!store) current = result.current;
      }
      if (!store && epoch !== buyerSessionEpoch()) return false;
      if (current && next.order) client.setQueryData([...reviewsKey, "own", next.order], current);
      if (!store && outcome.action === "delete")
        client.setQueriesData<OwnReviews>({ queryKey: [...reviewsKey, "own"] }, (data) =>
          data ? { ...data, items: data.items.filter((row) => row.id !== outcome?.id) } : data,
        );
      retain();
      live.current = undefined;
      await refresh();
      return !!outcome;
    } catch (e) {
      if (!store && epoch !== buyerSessionEpoch()) {
        retain();
        return false;
      }
      if (e instanceof HttpError && e.status < 500 && e.status !== 429) retain();
      if (e instanceof HttpError && [401, 403].includes(e.status)) {
        live.current = undefined;
        for (const name of Object.keys(sessionStorage))
          if (name.startsWith(`korzina:reviews:${store ? "seller" : "buyer"}:`)) sessionStorage.removeItem(name);
      }
      setError(e);
      return false;
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  async function update() {
    await refresh();
    retain();
    live.current = undefined;
    setError(undefined);
    setUnresolved(false);
  }
  return {
    perform,
    update,
    pending,
    error,
    busy,
    denied,
    conflict,
    unresolved,
    locked: busy || !!pending || conflict || denied,
  };
}
