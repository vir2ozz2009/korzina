import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { HttpError } from "../../shared/http-error";
import { materialRequest, useInvalidateMaterials } from "./seller-api";

type Attempt = { path: string; body: string; key: string };
export function useMaterialCommand<T>(store: string, account: string) {
  const storageKey = `korzina:material-command:${store}:${account}`;
  const [attempt, setAttempt] = useState<Attempt | undefined>(() => {
    try {
      const value = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as Attempt | null;
      return value && typeof value.path === "string" && typeof value.body === "string" && typeof value.key === "string"
        ? value
        : undefined;
    } catch {
      return undefined;
    }
  });
  const invalidate = useInvalidateMaterials(store);
  function retain(value?: Attempt) {
    setAttempt(value);
    try {
      if (value) sessionStorage.setItem(storageKey, JSON.stringify(value));
      else sessionStorage.removeItem(storageKey);
    } catch {
      /* The live attempt still remains recoverable in this form. */
    }
  }
  const mutation = useMutation({
    mutationFn: async (input: { path: string; input: unknown } | undefined) => {
      const body = input ? JSON.stringify(input.input) : attempt?.body;
      let stored: Attempt | undefined;
      try {
        stored = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") ?? undefined;
      } catch {}
      const next =
        attempt ?? stored ?? (input ? { path: input.path, body: body ?? "{}", key: crypto.randomUUID() } : undefined);
      if (!next) throw new Error("Нет неподтверждённой команды");
      if (input && (next.body !== body || next.path !== input.path)) {
        retain(next);
        throw new Error("Проверяем сохранение");
      }
      retain(next);
      try {
        const result = await materialRequest<T>(store, next.path, {
          method: "POST",
          body: next.body,
          headers: { "Content-Type": "application/json", "Idempotency-Key": next.key },
        });
        retain();
        return result;
      } catch (error) {
        if (error instanceof HttpError && error.status < 500) retain();
        throw error;
      }
    },
    onSuccess: invalidate,
  });
  return { ...mutation, attempt, locked: mutation.isPending || !!attempt };
}
