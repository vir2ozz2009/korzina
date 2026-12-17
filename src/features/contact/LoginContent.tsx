import { useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useToast } from "../../app/shell/ToastProvider";
import { telegramLaunch } from "../../app/telegram/launch";
import { shopKey } from "../../shared/shop-api";
import {
  type ContactLoginMode,
  saveTelegramAttempt,
  type TelegramBrowserAttempt,
} from "../../shared/telegram-browser-attempt";
import { useTelegramAttemptExpiry } from "../../shared/useTelegramAttemptExpiry";
import { Button } from "../../ui/Button";
import { SkeletonBlock } from "../../ui/SkeletonBlock";
import { TelegramLoginLink } from "../../ui/TelegramLoginLink";
import { storeCashbackAttempt } from "../cashback";
import { clearFavoriteAttempt } from "../favorite-product";
import { useContact } from "./api";
import { createContactOpening, takeContactOpening } from "./direct-login";
import { PhoneForm } from "./PhoneForm";
import { confirmBrowserMerge, finishBrowserLogin } from "./telegram-login";

export function LoginContent({
  initial,
  resume,
  close,
  setMergeTitle,
  setPhoneTitle,
  watchOrder,
}: {
  watchOrder?: number;
  initial: ContactLoginMode;
  resume?: TelegramBrowserAttempt;
  close: () => void;
  setMergeTitle: (value: boolean) => void;
  setPhoneTitle: (value: boolean) => void;
}) {
  const [phone, setPhone] = useState(initial === "phone" || (initial !== "link" && telegramLaunch));
  const [opening, setOpening] = useState(false);
  const [attempt, setAttempt] = useState(resume);
  const [merge, setMerge] = useState<string>();
  const [merging, setMerging] = useState(false);
  const [message, setMessage] = useState("");
  const startRequest = useRef<ReturnType<typeof createContactOpening> | undefined>(undefined);
  const [direct] = useState(takeContactOpening);
  const finishRequest = useRef<AbortController>(null);
  const contact = useContact(phone);
  const client = useQueryClient();
  const notify = useToast();
  const mountGeneration = useRef(0);
  useEffect(() => {
    const generation = ++mountGeneration.current;
    return () => {
      queueMicrotask(() => {
        if (mountGeneration.current !== generation) return;
        startRequest.current?.cancel();
        startRequest.current = undefined;
      });
    };
  }, []);

  async function begin() {
    setOpening(true);
    setMessage("");
    const current = direct && !started.current ? direct : createContactOpening(initial, watchOrder);
    started.current = true;
    startRequest.current = current;
    try {
      const value = await current.result;
      if (startRequest.current === current) setAttempt(value);
    } catch (error) {
      if (startRequest.current === current) setMessage(error instanceof Error ? error.message : "Попробуйте ещё раз");
    } finally {
      if (startRequest.current === current) setOpening(false);
    }
  }

  async function complete(signal: AbortSignal) {
    storeCashbackAttempt();
    clearFavoriteAttempt();
    const keys = [
      "buyer-orders",
      "order",
      "favorites",
      "profile",
      "cashback",
      "referrals",
      "regular-orders",
      "favorite-product",
      "live-session",
      "receiving",
      "quote",
      "purchase-summary",
    ];
    const filters = {
      predicate: ({ queryKey }: { queryKey: readonly unknown[] }) =>
        queryKey[0] === "shop" &&
        queryKey[1] === shopKey &&
        keys.includes(String(queryKey[2])) &&
        !(queryKey[2] === "favorite-product" && queryKey[3] === "terms"),
    };
    // The old guest cookie may already be revoked while a contact request is still in flight.
    await Promise.all([
      client.cancelQueries(filters),
      client.cancelQueries({ queryKey: ["shop", shopKey, "contact"], exact: true }),
    ]);
    client.removeQueries(filters);
    void client.invalidateQueries({ queryKey: ["shop", shopKey] });
    if (!signal.aborted) {
      notify("Вы вошли через Telegram");
      close();
    }
  }

  const completeLogin = useEffectEvent(complete);
  const beginLogin = useEffectEvent(begin);
  const started = useRef(false);
  useEffect(() => {
    if (!resume && !started.current && !phone) {
      void beginLogin();
    }
  }, [resume, phone]);

  useTelegramAttemptExpiry(merge || phone ? undefined : attempt, () => {
    finishRequest.current?.abort();
    saveTelegramAttempt("contact");
    setAttempt(undefined);
    void beginLogin();
  });

  useEffect(() => {
    if (!attempt || phone) return;
    const request = new AbortController();
    finishRequest.current = request;
    const { signal } = request;
    async function finish(current: TelegramBrowserAttempt) {
      try {
        const result = await finishBrowserLogin(current.exchange, current.expiresAt, signal);
        if (signal.aborted) return;
        if (result === "merge") {
          setMerge(current.exchange);
          setMergeTitle(true);
        } else await completeLogin(signal);
      } catch (error) {
        if (signal.aborted) return;
        saveTelegramAttempt("contact");
        setAttempt(undefined);
        if (Date.now() >= current.expiresAt) void beginLogin();
        else setMessage(error instanceof Error ? error.message : "Попробуйте ещё раз");
      }
    }
    void finish(attempt);
    return () => request.abort();
  }, [attempt, phone, setMergeTitle]);

  if (merge)
    return (
      <div className="space-y-2">
        <p>Перенесём заказы, адреса и избранное в профиль Telegram.</p>
        {opening && <p role="status">Готовим вход…</p>}
        {message && <p role="alert">{message}</p>}
        <Button
          full
          loading={merging}
          onClick={async () => {
            const signal = finishRequest.current?.signal;
            if (!signal || merging) return;
            setMerging(true);
            setMessage("");
            try {
              await confirmBrowserMerge(merge, signal);
              await complete(signal);
            } catch (error) {
              if (!signal.aborted) setMessage(error instanceof Error ? error.message : "Не удалось объединить профили");
            } finally {
              if (!signal.aborted) setMerging(false);
            }
          }}
        >
          Объединить
        </Button>
        <Button full variant="secondary" disabled={merging} onClick={close}>
          Отмена
        </Button>
      </div>
    );

  if (phone) {
    if (contact.data) return <PhoneForm contact={contact.data} close={close} />;
    if (contact.isPending) return <SkeletonBlock className="h-36" />;
    return (
      <Button full variant="secondary" onClick={() => void contact.refetch()}>
        Повторить загрузку
      </Button>
    );
  }
  return (
    <div className="space-y-2 text-center">
      {opening && <p role="status">Готовим вход…</p>}
      {message && <p role="alert">Не удалось войти. {message}</p>}
      {attempt ? (
        <>
          <p role="status">Завершите вход в Telegram и вернитесь сюда</p>
          <TelegramLoginLink
            url={attempt.url}
            onClick={() => saveTelegramAttempt("contact", { ...attempt, mode: initial })}
          />
        </>
      ) : (
        <Button full loading={opening} icon={<Send size={16} />} onClick={() => void begin()}>
          {message ? "Повторить вход" : "Войти через Telegram"}
        </Button>
      )}
      {initial !== "link" && (
        <button
          type="button"
          className="b1-phone-exit"
          onClick={() => {
            startRequest.current?.cancel();
            startRequest.current = undefined;
            finishRequest.current?.abort();
            saveTelegramAttempt("contact");
            setPhoneTitle(true);
            setPhone(true);
          }}
        >
          У меня нет Telegram
        </button>
      )}
    </div>
  );
}
