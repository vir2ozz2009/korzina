import { useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { RestockState } from "../../../shared/contracts/made-to-order";
import { errorKind } from "../../../shared/http-error";
import { useFeature } from "../../../shared/useFeature";
import { Button } from "../../../ui/Button";
import { IconButton } from "../../../ui/IconButton";
import { ContactSheet, startContactLogin } from "../../contact";
import { restockKey, restockRead, useRestockCommand } from "../api";

type Context = {
  register: (id: string) => () => void;
  states: RestockState[];
  telegram: boolean;
  kind: "guest" | "telegram";
  notice: { variantId: string; message: string } | null;
  setNotice: (notice: { variantId: string; message: string } | null) => void;
  error: Error | null;
  retry: () => void;
};
const Context = createContext<Context | null>(null);
export function RestockProvider({ children, enabled = true }: { children: ReactNode; enabled?: boolean }) {
  const counts = useRef(new Map<string, number>()),
    [ids, setIds] = useState<string[]>([]);
  const [notice, setNotice] = useState<Context["notice"]>(null);
  const feature = useFeature("restockAsk");
  const register = useCallback((id: string) => {
    const countsById = counts.current;
    countsById.set(id, (countsById.get(id) ?? 0) + 1);
    setIds([...countsById.keys()].sort());
    return () => {
      const n = (countsById.get(id) ?? 1) - 1;
      if (n) countsById.set(id, n);
      else countsById.delete(id);
      setIds([...countsById.keys()].sort());
    };
  }, []);
  const query = useQuery({
    queryKey: [...restockKey, ids.join(",")],
    enabled: enabled && feature && ids.length > 0,
    retry: false,
    queryFn: ({ signal }) => restockRead(ids, signal),
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
  });
  return (
    <Context
      value={{
        register,
        states: query.data?.items ?? [],
        telegram: query.data?.telegramAvailable ?? false,
        kind: query.data?.kind ?? "guest",
        notice,
        setNotice,
        error: query.error,
        retry: () => void query.refetch(),
      }}
    >
      {children}
    </Context>
  );
}
export function RestockButton({
  variantId,
  showNotice = true,
  compact = false,
}: {
  variantId: string;
  showNotice?: boolean;
  compact?: boolean;
}) {
  const context = useContext(Context),
    enabled = useFeature("restockAsk"),
    client = useQueryClient();
  const mutation = useRestockCommand(),
    attempt = useRef<{ state: RestockState; selected: boolean; key: string }>(undefined);
  const register = context?.register;
  useEffect(() => (enabled && register ? register(variantId) : undefined), [register, enabled, variantId]);
  if (!enabled || !context) return null;
  const state = context.states.find((item) => item.variantId === variantId);
  const unknown = !!mutation.error && errorKind(mutation.error) === "retry";
  const submit = () => {
    if (!state) return;
    const input =
      unknown && attempt.current ? attempt.current : { state, selected: !state.selected, key: crypto.randomUUID() };
    attempt.current = input;
    mutation.mutate(input, {
      onSuccess: (next) => {
        client.setQueriesData<{ items: RestockState[]; telegramAvailable: boolean }>(
          { queryKey: restockKey },
          (data) =>
            data
              ? { ...data, items: data.items.map((item) => (item.variantId === next.variantId ? next : item)) }
              : data,
        );
        attempt.current = undefined;
        context.setNotice(
          next.selected
            ? {
                variantId,
                message: context.telegram
                  ? "Магазин увидит просьбу. Напишем в Telegram"
                  : context.kind === "telegram"
                    ? "Магазин увидит просьбу. Подключите Telegram для сообщения"
                    : "Магазин увидит просьбу",
              }
            : null,
        );
      },
    });
  };
  return (
    <div className="made-order">
      <Button
        variant={state?.selected ? "soft" : "secondary"}
        size="md"
        className={compact ? "w-full whitespace-normal! px-2! text-small! leading-4!" : ""}
        aria-pressed={!!state?.selected}
        disabled={mutation.isPending || !state?.available}
        loading={mutation.isPending}
        onClick={submit}
      >
        {unknown ? "Проверить просьбу" : state?.selected ? "Ждёте ✓" : "Привезите ещё"}
      </Button>
      {context.error && (
        <button type="button" onClick={context.retry}>
          Не удалось загрузить. Повторить
        </button>
      )}
      {mutation.error && (
        <p role="alert" className="text-small text-status-danger-foreground">
          Не удалось сохранить.{" "}
          <button type="button" onClick={submit}>
            Повторить
          </button>
        </p>
      )}
      {showNotice && <RestockNotice variantId={variantId} />}
    </div>
  );
}

export function RestockNotice({ variantId }: { variantId?: string }) {
  const context = useContext(Context),
    [login, setLogin] = useState(false);
  const client = useQueryClient();
  if (!context?.notice || (variantId && context.notice.variantId !== variantId)) return null;
  return (
    <div className={variantId ? "m-toast" : "m-toast m-toast-in-sheet"} role="status">
      <span>{context.notice.message}</span>
      {!context.telegram && (
        <button
          type="button"
          onClick={() => {
            startContactLogin();
            setLogin(true);
          }}
        >
          {context.kind === "telegram" ? "Подключить Telegram" : "Войти, чтобы получить сообщение"}
        </button>
      )}
      <IconButton aria-label="Закрыть сообщение" onClick={() => context.setNotice(null)}>
        <X size={18} />
      </IconButton>
      <ContactSheet
        mode={login ? "telegram" : undefined}
        close={() => {
          setLogin(false);
          void client.invalidateQueries({ queryKey: restockKey });
        }}
      />
    </div>
  );
}
