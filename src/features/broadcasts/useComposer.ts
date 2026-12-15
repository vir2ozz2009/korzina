import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  consumeBroadcastPreset,
  emptyBroadcast,
  readBroadcastAttempt,
  readBroadcastDraft,
  readBroadcastPreset,
  writeBroadcastAttempt,
  writeBroadcastDraft,
} from "../../shared/broadcast-drafts";
import { type BroadcastInput, broadcastText } from "../../shared/contracts/broadcasts";
import { HttpError } from "../../shared/http-error";
import { type BroadcastProduct, broadcastRequest, readBroadcasts, sendBroadcast } from "./api";
export function useComposer(store: string, identity: string) {
  const [initial] = useState(() => {
    const draft = readBroadcastDraft(),
      preset = readBroadcastPreset();
    const replace = !!(preset && draft !== preset && (draft.title || draft.text || draft.photoId || draft.productId));
    const input = preset && !replace ? preset : draft;
    return { input, preset, replace };
  });
  useEffect(() => {
    writeBroadcastDraft(initial.input);
  }, [initial]);
  const [input, setInput] = useState(initial.input);
  const [target, setTarget] = useState(input.productId ? "product" : "shop");
  const [selected, setSelected] = useState<BroadcastProduct>();
  const [attempted, setAttempted] = useState(false);
  const [sheet, setSheet] = useState(false);
  const pendingPreset = initial.preset;
  const [dialog, setDialog] = useState(initial.replace ? "replace" : "");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [testError, setTestError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<string>();
  const [unavailable, setUnavailable] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(0);
  const [uncertain, setUncertain] = useState(!!readBroadcastAttempt());
  const mounted = useRef(true);
  const operation = useRef<{ signature: string; key: string; input: BroadcastInput } | undefined>(undefined);
  const pickerTrigger = useRef<HTMLButtonElement>(null);
  const historyRef = useRef<HTMLElement>(null);
  const query = useQuery({
    queryKey: ["seller-broadcasts", store, identity],
    queryFn: ({ signal }) => readBroadcasts(store, signal),
    retry: false,
    refetchInterval: (q) => (q.state.data?.active || q.state.data?.rows.some((r) => r.deletable) ? 3000 : 30_000),
  });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  function set(next: BroadcastInput) {
    consumeBroadcastPreset(initial.preset);
    setInput(next);
    writeBroadcastDraft(next);
    setNotice("");
    setError("");
  }
  function fill() {
    if (!pendingPreset) return;
    set(pendingPreset);
    setTarget(pendingPreset.productId ? "product" : "shop");
    setSelected(undefined);
    setAttempted(false);
    setDialog("");
    setPhotoVersion((v) => v + 1);
  }
  const productQuery = useQuery({
    queryKey: ["broadcast-products", identity, input.productId],
    enabled: !!input.productId,
    retry: false,
    queryFn: ({ signal }) =>
      broadcastRequest<{ products: BroadcastProduct[] }>(
        store,
        `/products?id=${encodeURIComponent(input.productId ?? "")}`,
        undefined,
        undefined,
        signal,
      ),
  });
  const productUnavailable =
    unavailable || (!!input.productId && productQuery.isSuccess && !productQuery.data?.products.length);
  const invalid = !input.text.trim() || (target === "product" && !input.productId);
  const blocked = broadcastText(input).length > 1024 || productUnavailable || (attempted && invalid);
  function validate() {
    setAttempted(true);
    if (invalid || blocked) {
      requestAnimationFrame(() => {
        const field = document.querySelector<HTMLElement>('.b144-form [aria-invalid="true"]');
        (field ?? pickerTrigger.current)?.focus();
      });
      return false;
    }
    return true;
  }
  function choose(product: BroadcastProduct) {
    setSelected(product);
    set({ ...input, productId: product.id });
    setTarget("product");
    setUnavailable(false);
    setSheet(false);
  }
  function completed() {
    set(emptyBroadcast());
    setTarget("shop");
    setSelected(undefined);
    setAttempted(false);
    setPhotoVersion((v) => v + 1);
    writeBroadcastAttempt(undefined);
    setUncertain(false);
    operation.current = undefined;
  }
  async function run(test: boolean) {
    if (busy || (!uncertain && !validate())) return;
    const signature = JSON.stringify({ test, input });
    if (!operation.current || operation.current.signature !== signature)
      operation.current = { signature, key: crypto.randomUUID(), input: { ...input } };
    const command = (!test && readBroadcastAttempt()) || operation.current;
    if (!test) writeBroadcastAttempt(command);
    setBusy(true);
    setError("");
    setTestError(false);
    setDialog("");
    try {
      const result = await sendBroadcast(store, command.input, command.key, test);
      if (!mounted.current) return;
      if (test) {
        setTestError(!result.ok);
        setNotice(result.ok ? "Отправлено вам в Telegram" : "");
        operation.current = undefined;
      } else {
        completed();
        await query.refetch();
        requestAnimationFrame(() => historyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
      }
    } catch (failure) {
      if (!mounted.current) return;
      if (failure instanceof HttpError && /Товар больше недоступен/.test(failure.message)) setUnavailable(true);
      if (test) setTestError(true);
      else {
        const unknown = !(failure instanceof HttpError && [400, 401, 403, 409].includes(failure.status));
        if (unknown) {
          setUncertain(true);
          try {
            const state = await readBroadcasts(store, undefined, command.key);
            if (!mounted.current) return;
            if (state.started) {
              completed();
              await query.refetch();
              return;
            }
          } catch {
            /* Keep the original command until an explicit retry confirms its outcome. */
          }
        } else {
          writeBroadcastAttempt(undefined);
          setUncertain(false);
        }
        setError(failure instanceof Error ? failure.message : "Не удалось отправить. Повторите.");
        await query.refetch();
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  async function remove() {
    if (!deleting || busy) return;
    setBusy(true);
    setError("");
    setDialog("");
    try {
      await broadcastRequest(store, `/${deleting}/delete`, {}, crypto.randomUUID());
      if (mounted.current) await query.refetch();
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message : "Не удалось удалить. Повторите.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  return {
    uncertain,
    input,
    set,
    target,
    setTarget: (value: string) => {
      setTarget(value);
      if (value === "shop") {
        set({ ...input, productId: null });
        setUnavailable(false);
      } else if (selected) set({ ...input, productId: selected.id });
    },
    selected: selected ?? productQuery.data?.products[0],
    attempted,
    sheet,
    setSheet,
    dialog,
    setDialog: (value: string) => {
      if (!value && dialog === "replace") consumeBroadcastPreset(initial.preset);
      setDialog(value);
    },
    notice,
    error,
    testError,
    busy,
    unavailable: productUnavailable,
    photoVersion,
    query,
    blocked,
    pickerTrigger,
    historyRef,
    choose,
    run,
    confirm: () => (dialog === "send" ? void run(false) : dialog === "replace" ? fill() : void remove()),
    requestSend: () => {
      if (validate()) setDialog("send");
    },
    requestDelete: (id: string) => {
      setDeleting(id);
      setDialog("delete");
    },
  };
}
