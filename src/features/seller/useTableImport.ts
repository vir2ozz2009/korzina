import { useCallback, useEffect, useRef, useState } from "react";
import type { TableApply, TablePreview } from "../../shared/contracts/seller-tables";
import { errorKind, HttpError } from "../../shared/http-error";
import { sellerSessionEpoch } from "./api";
import { tableApply, tablePreview, tableResult } from "./tables-api";

type Pending = { body: TableApply; key: string };
type State = {
  preview?: TablePreview;
  name: string;
  choice: "current" | "file";
  phase: "idle" | "checking" | "applying" | "recovering" | "unknown";
  error: string;
  hidden: boolean;
};
const blank = (): State => ({ name: "", choice: "current", phase: "idle", error: "", hidden: false });
let retained: { scope: string; state: State } | undefined;
export function clearTableImport() {
  retained = undefined;
}
export function useTableImport(store: string, account: string) {
  const scope = `${sellerSessionEpoch()}:${store}:${account}`;
  const storageKey = `korzina:table-command:${store}:${account}`;
  const [state, update] = useState<State>(() => {
    if (retained?.scope === scope) return retained.state;
    retained = undefined;
    return blank();
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  const pending = useRef<Pending | undefined>(undefined);
  const abort = useRef(new AbortController());
  const alive = useRef(true);
  const set = useCallback(
    (value: Partial<State>) => {
      if (!alive.current || scope !== `${sellerSessionEpoch()}:${store}:${account}`) return;
      const next = { ...stateRef.current, ...value };
      stateRef.current = next;
      retained = { scope, state: next };
      update(next);
    },
    [scope, store, account],
  );
  const clearPointer = useCallback(() => {
    localStorage.removeItem(storageKey);
    pending.current = undefined;
  }, [storageKey]);
  const recover = useCallback(async () => {
    if (!pending.current) return;
    set({ phase: "recovering", error: "", hidden: false });
    try {
      const preview = await tableResult(store, pending.current.body.id, abort.current.signal);
      if (!alive.current) return;
      if (preview.result) clearPointer();
      set({ preview, phase: preview.result ? "idle" : "unknown" });
    } catch (error) {
      if (!alive.current) return;
      if (error instanceof HttpError && (error.status === 404 || error.status === 409)) {
        clearPointer();
        set({ ...blank(), error: `${error.message}. Выберите файл ещё раз` });
      } else if (errorKind(error) === "access") set({ ...blank(), error: (error as Error).message });
      else set({ phase: "unknown", error: "Не удалось проверить. Повторить" });
    }
  }, [store, set, clearPointer]);
  useEffect(() => {
    alive.current = true;
    abort.current = new AbortController();
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        pending.current = JSON.parse(stored) as Pending;
        void recover();
      }
    } catch {
      set({ error: "Не удалось восстановить результат" });
    }
    return () => {
      if (retained?.scope === scope && retained.state.phase === "checking")
        retained = { scope, state: { ...retained.state, phase: "idle" } };
      alive.current = false;
      abort.current.abort();
    };
  }, [storageKey, set, recover, scope]);
  async function upload(file: File) {
    if (pending.current) {
      await recover();
      return;
    }
    set({ ...blank(), phase: "checking", name: file.name });
    try {
      set({ preview: await tablePreview(store, file, abort.current.signal), phase: "idle" });
    } catch (error) {
      set({ phase: "idle", error: (error as Error).message });
    }
  }
  async function apply() {
    const preview = stateRef.current.preview;
    if (!preview) return;
    const command = pending.current ?? {
      body: { id: preview.id, version: preview.version, choice: stateRef.current.choice },
      key: crypto.randomUUID(),
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(command));
      pending.current = command;
    } catch {
      set({ error: "Разрешите хранение данных браузера для безопасного применения" });
      return;
    }
    set({ phase: "applying", error: "" });
    try {
      const result = await tableApply(store, command.body, command.key, abort.current.signal);
      if (!alive.current) return;
      clearPointer();
      set({ preview: result, phase: "idle" });
    } catch (error) {
      if (!alive.current) return;
      if (errorKind(error) === "retry") {
        await recover();
        return;
      }
      clearPointer();
      const fresh =
        error instanceof HttpError ? (error.details as { preview?: TablePreview } | undefined)?.preview : undefined;
      if (errorKind(error) === "access") set({ ...blank(), error: (error as Error).message });
      else
        set({
          ...(fresh
            ? { preview: fresh }
            : error instanceof HttpError && (error.status === 404 || error.status === 409)
              ? { preview: undefined }
              : {}),
          phase: "idle",
          choice: "current",
          error: (error as Error).message,
        });
    }
  }
  return {
    state,
    upload,
    apply,
    recover,
    choose: (choice: "current" | "file") => set({ choice }),
    close: () => set({ hidden: true }),
    reopen: () => set({ hidden: false }),
    unknown: !!pending.current,
  };
}
