import { useEffect, useRef, useState } from "react";
import { buyerSessionEpoch } from "../../shared/buyer-session-epoch";
import { HttpError } from "../../shared/http-error";
import { RateLimit } from "./api";

import { clearFavoriteAttempt, favoriteSessionGeneration, keyFor, recalled } from "./attempt";

type Request = <T>(path: string, body?: unknown, key?: string) => Promise<T>;
export function useFavoriteCommand<I, O>(scope: string, request: Request, success: (result: O, input: I) => void) {
  const [pending, setPending] = useState(() => recalled<I>(scope));
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false),
    [wait, setWait] = useState(() => (pending?.retryAt ?? 0) > Date.now());
  const lock = useRef(false),
    mounted = useRef(false),
    pendingGeneration = useRef(favoriteSessionGeneration(scope));
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    const retryAt = pending?.retryAt;
    if (!retryAt || retryAt <= Date.now()) return;
    setWait(true);
    const timer = setTimeout(() => setWait(false), Math.max(0, retryAt - Date.now()));
    return () => clearTimeout(timer);
  }, [pending?.retryAt]);
  const denied = error instanceof HttpError && [401, 403].includes(error.status);
  const conflict = error instanceof HttpError && error.status === 409;
  async function perform(input?: I) {
    if (lock.current || denied || wait || (pending?.retryAt ?? 0) > Date.now() || !scope || (!pending && !input))
      return;
    const attempt = pending ?? { input: input!, key: crypto.randomUUID() };
    if (pending && pendingGeneration.current !== favoriteSessionGeneration(scope)) {
      setPending(undefined);
      setError(undefined);
      return;
    }
    const epoch = buyerSessionEpoch(),
      generation = favoriteSessionGeneration(scope);
    const stale = () =>
      epoch !== buyerSessionEpoch() || generation !== favoriteSessionGeneration(scope) || !mounted.current;
    pendingGeneration.current = generation;
    lock.current = true;
    setBusy(true);
    setError(undefined);
    try {
      try {
        sessionStorage.setItem(keyFor(scope), JSON.stringify({ ...attempt, scope }));
      } catch {}
      let value = pending ? (await request<{ result: O | null }>("/result", { key: attempt.key })).result : null;
      if (!value) {
        if (stale()) return;
        value = await request<O>("", attempt.input, attempt.key);
      }
      if (stale()) return;
      clearFavoriteAttempt(scope);
      setPending(undefined);
      success(value, attempt.input);
    } catch (e) {
      if (stale()) return;
      if (e instanceof RateLimit) {
        const delayed = { ...attempt, retryAt: e.until };
        setPending(delayed);
        try {
          sessionStorage.setItem(keyFor(scope), JSON.stringify({ ...delayed, scope }));
        } catch {}
      } else if (!(e instanceof HttpError) || e.status >= 500) setPending(attempt);
      else {
        clearFavoriteAttempt(scope);
        setPending(undefined);
      }
      setError(e);
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return {
    pending,
    error,
    busy,
    wait,
    denied,
    conflict,
    clear: (authenticated = false) => {
      if (!denied || (authenticated && error instanceof HttpError && error.status === 401)) setError(undefined);
    },
    perform,
  };
}
