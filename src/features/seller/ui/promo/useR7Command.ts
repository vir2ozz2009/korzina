import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { z } from "zod";
import type { referralCommand } from "../../../../shared/contracts/referrals";
import type { regularProgramInput } from "../../../../shared/contracts/regular-orders";
import { HttpError } from "../../../../shared/http-error";
import { programResult, saveProgram } from "../../../referrals";
import { useSaveRegular } from "../../../regular-orders";
import { promoRequest } from "./api";
import type { ProgramKey } from "./mechanics";
import { programRequest } from "./r7-data";

type Command = { key: string; path: string; program?: ProgramKey; body: unknown };
export function useR7Command(store: string, account: string) {
  const regular = useSaveRegular(store, account);
  const client = useQueryClient(),
    attempt = useRef<Command | undefined>(undefined);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [uncertain, setUncertain] = useState(false),
    [denied, setDenied] = useState(false);
  const lock = useRef(false);
  async function run(command: Omit<Command, "key">, done?: () => void) {
    if (lock.current || denied) return false;
    const signature = JSON.stringify(command);
    const previous = attempt.current;
    if (
      previous &&
      JSON.stringify({ path: previous.path, program: previous.program, body: previous.body }) !== signature
    )
      return false;
    const next = previous ?? { ...command, key: crypto.randomUUID() };
    attempt.current = next;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (next.program === "regular")
        await regular.mutateAsync({ input: next.body as z.infer<typeof regularProgramInput>, key: next.key });
      else if (next.program) {
        if (uncertain && ["friends", "regular"].includes(next.program)) {
          const prior =
            next.program === "friends"
              ? await programResult(store, next.key)
              : await programRequest<{ result: unknown }>(store, next.program, { key: next.key }, undefined, "/result");
          if (!prior.result)
            next.program === "friends"
              ? await saveProgram(store, next.body as z.infer<typeof referralCommand>, next.key)
              : await programRequest(store, next.program, next.body, next.key);
        } else
          next.program === "friends"
            ? await saveProgram(store, next.body as z.infer<typeof referralCommand>, next.key)
            : await programRequest(store, next.program, next.body, next.key);
      } else await promoRequest(store, next.path, {}, { body: next.body, key: next.key });
      attempt.current = undefined;
      setUncertain(false);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["seller-promotions", store, account] }),
        client.invalidateQueries({ queryKey: ["r7-program", store, account] }),
        client.invalidateQueries({ queryKey: ["seller-cashback", store, account] }),
        client.invalidateQueries({ queryKey: ["seller-favorite", store, account] }),
        client.invalidateQueries({ queryKey: ["seller-regular", store, account] }),
        client.invalidateQueries({ queryKey: ["seller-referrals", store, account] }),
      ]);
      done?.();
      return true;
    } catch (e) {
      const pending = !(e instanceof HttpError) || e.status >= 500;
      setUncertain(pending);
      if (!pending) attempt.current = undefined;
      if (e instanceof HttpError && [401, 403].includes(e.status)) {
        setDenied(true);
        client.removeQueries({ predicate: (q) => q.queryKey.includes(store) && q.queryKey.includes(account) });
      }
      if (e instanceof HttpError && e.code === "VERSION_CONFLICT") {
        await client.invalidateQueries({
          predicate: (q) => q.queryKey.includes(store) && q.queryKey.includes(account),
        });
        setError("Условия изменились. Проверьте ещё раз");
      } else
        setError(
          pending
            ? "Не удалось узнать результат. Повторите запрос."
            : e instanceof Error
              ? e.message
              : "Не удалось сохранить",
        );
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { run, busy, error, uncertain, denied };
}
