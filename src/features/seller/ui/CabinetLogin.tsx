import { useRouterState } from "@tanstack/react-router";
import { Send } from "lucide-react";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "../../../app/shell/ToastProvider";
import { loadTelegram } from "../../../app/telegram/adapter";
import { telegramLaunch } from "../../../app/telegram/launch";
import { readTelegramAttempt, saveTelegramAttempt } from "../../../shared/telegram-browser-attempt";
import { useTelegramAttemptExpiry } from "../../../shared/useTelegramAttemptExpiry";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { TelegramLoginLink } from "../../../ui/TelegramLoginLink";
import { useEnterCabinet } from "../api";
import { finishCabinetLogin, startCabinetLogin } from "../browser-login";

type Exchange = Awaited<ReturnType<typeof startCabinetLogin>>;
const message = (error: unknown) => (error instanceof Error ? error.message : "Не удалось подготовить вход");

export function CabinetLogin({
  store,
  ready,
  automaticLoginAttempted,
}: {
  store?: string;
  ready: () => void;
  automaticLoginAttempted: RefObject<boolean>;
}) {
  const shop = useRouterState({ select: (state) => state.location.search.shop });
  const loginStore = store ?? (typeof shop === "string" ? shop : undefined);
  const { mutateAsync: enter } = useEnterCabinet();
  const notify = useToast();
  const [exchange, setExchange] = useState<Exchange | undefined>(() => readTelegramAttempt("seller"));
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const startRequest = useRef<AbortController | undefined>(undefined);
  const mountGeneration = useRef(0);
  const completed = useRef(false);
  useEffect(() => {
    const generation = ++mountGeneration.current;
    return () => {
      queueMicrotask(() => {
        if (mountGeneration.current === generation) startRequest.current?.abort();
      });
    };
  }, []);

  useTelegramAttemptExpiry(exchange, () => {
    saveTelegramAttempt("seller");
    setExchange(undefined);
    setError("");
  });

  useEffect(() => {
    if (!exchange) return;
    const request = new AbortController();
    const { signal } = request;
    void finishCabinetLogin(exchange, signal)
      .then(() => {
        if (signal.aborted) return;
        completed.current = true;
        saveTelegramAttempt("seller");
        setExchange(undefined);
        notify("Вы вошли через Telegram");
        ready();
      })
      .catch((error: unknown) => {
        if (signal.aborted) return;
        saveTelegramAttempt("seller");
        setExchange(undefined);
        setError(Date.now() >= exchange.expiresAt ? "" : message(error));
      });
    return () => request.abort();
  }, [exchange, notify, ready]);

  const start = useCallback(async () => {
    if (startRequest.current) return;
    setError("");
    setStarting(true);
    const request = new AbortController();
    startRequest.current = request;
    try {
      if (telegramLaunch) {
        const telegram = await loadTelegram();
        if (!telegram?.initData) throw new Error("Откройте кабинет из Telegram");
        await enter({ initData: telegram.initData, store: loginStore });
        if (!request.signal.aborted) ready();
      } else {
        const attempt = await startCabinetLogin(request.signal, loginStore);
        if (request.signal.aborted) return;
        saveTelegramAttempt("seller", attempt);
        setExchange(attempt);
      }
    } catch (error) {
      if (!request.signal.aborted) setError(message(error));
    } finally {
      if (!request.signal.aborted) {
        setStarting(false);
        startRequest.current = undefined;
      }
    }
  }, [enter, loginStore, ready]);
  useEffect(() => {
    if (completed.current || exchange || starting || error) return;
    if (telegramLaunch) {
      if (automaticLoginAttempted.current) return;
      automaticLoginAttempted.current = true;
    }
    void start();
  }, [automaticLoginAttempted, exchange, starting, error, start]);

  return (
    <Card size="lg" className="space-y-5">
      <img src="/brand/korzina.svg" alt="Korzina" className="mx-auto size-16" />
      {error && <p role="alert">{error}</p>}
      {exchange ? (
        <>
          <p role="status">Завершите вход в Telegram и вернитесь сюда</p>
          <TelegramLoginLink url={exchange.url} onClick={() => saveTelegramAttempt("seller", exchange)} />
        </>
      ) : (
        <Button full size="lg" icon={<Send size={18} />} loading={starting} onClick={() => void start()}>
          {error ? "Повторить вход" : "Войти через Telegram"}
        </Button>
      )}
    </Card>
  );
}
